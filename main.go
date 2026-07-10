package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type statsResponse struct {
	RequestsPerSecond int64  `json:"requests_per_second"`
	PeakRPS           int64  `json:"peak_rps"`
	TotalRequests     int64  `json:"total_requests"`
	TargetURL         string `json:"target_url"`
}

type debugResponse struct {
	TotalRequests int64            `json:"total_requests"`
	CurrentRPS    int64            `json:"current_rps"`
	PeakRPS       int64            `json:"peak_rps"`
	Routes        map[string]int64 `json:"routes"`
	Recent        []recentRequest  `json:"recent_requests"`
	Note          string           `json:"note"`
}

type recentRequest struct {
	Time       string `json:"time"`
	Method     string `json:"method"`
	Path       string `json:"path"`
	Host       string `json:"host"`
	RemoteAddr string `json:"remote_addr"`
	UserAgent  string `json:"user_agent"`
}

type dstatServer struct {
	publicDir    string
	requestCount atomic.Int64
	currentRPS   atomic.Int64
	peakRPS      atomic.Int64
	total        atomic.Int64
	mu           sync.RWMutex
	routesSeen   map[string]int64
	recent       []recentRequest
}

func newDstatServer(publicDir string) *dstatServer {
	server := &dstatServer{
		publicDir:  publicDir,
		routesSeen: make(map[string]int64),
		recent:     make([]recentRequest, 0, 50),
	}
	go server.calculateRPS()
	return server
}

func (s *dstatServer) calculateRPS() {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	for range ticker.C {
		rps := s.requestCount.Swap(0)
		s.currentRPS.Store(rps)
		s.updatePeak(rps)
	}
}

func (s *dstatServer) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", s.health)
	mux.HandleFunc("/api/stats", s.stats)
	mux.HandleFunc("/api/debug", s.debug)
	mux.HandleFunc("/target", s.target)
	mux.Handle("/", http.FileServer(http.Dir(s.publicDir)))
	return s.countEveryIncomingRequest(mux)
}

func (s *dstatServer) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, map[string]bool{"ok": true})
}

func (s *dstatServer) stats(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	writeJSON(w, statsResponse{
		RequestsPerSecond: s.currentRPS.Load(),
		PeakRPS:           s.peakRPS.Load(),
		TotalRequests:     s.total.Load(),
		TargetURL:         publicTargetURL(r),
	})
}

func (s *dstatServer) debug(w http.ResponseWriter, _ *http.Request) {
	s.mu.RLock()
	routes := make(map[string]int64, len(s.routesSeen))
	for route, count := range s.routesSeen {
		routes[route] = count
	}
	recent := append([]recentRequest(nil), s.recent...)
	s.mu.RUnlock()

	sort.Slice(recent, func(i, j int) bool {
		return recent[i].Time > recent[j].Time
	})

	writeJSON(w, debugResponse{
		TotalRequests: s.total.Load(),
		CurrentRPS:    s.currentRPS.Load(),
		PeakRPS:       s.peakRPS.Load(),
		Routes:        routes,
		Recent:        recent,
		Note:          "This service can only count HTTP requests that reach this Railway container. Railway does not expose all host/network traffic to the app.",
	})
}

func (s *dstatServer) target(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("OK"))
}

func (s *dstatServer) countEveryIncomingRequest(next http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if shouldCountRequest(r) {
			s.countRequest(r)
		}
		next.ServeHTTP(w, r)
	}
}

func (s *dstatServer) countRequest(r *http.Request) {
	s.requestCount.Add(1)
	s.total.Add(1)
	s.recordRequest(r)
}

func (s *dstatServer) recordRequest(r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()

	key := r.Method + " " + r.URL.Path
	s.routesSeen[key]++
	s.recent = append(s.recent, recentRequest{
		Time:       time.Now().UTC().Format(time.RFC3339),
		Method:     r.Method,
		Path:       r.URL.Path,
		Host:       r.Host,
		RemoteAddr: r.RemoteAddr,
		UserAgent:  r.UserAgent(),
	})
	if len(s.recent) > 50 {
		s.recent = s.recent[len(s.recent)-50:]
	}
}

func (s *dstatServer) updatePeak(rps int64) {
	for {
		current := s.peakRPS.Load()
		if rps <= current {
			return
		}
		if s.peakRPS.CompareAndSwap(current, rps) {
			return
		}
	}
}

func shouldCountRequest(r *http.Request) bool {
	path := r.URL.Path
	if path == "/health" || path == "/favicon.ico" || strings.HasPrefix(path, "/api/") {
		return false
	}
	return true
}

func publicTargetURL(r *http.Request) string {
	proto := firstForwardedValue(r.Header.Get("X-Forwarded-Proto"))
	if proto == "" {
		proto = "https"
		if r.TLS == nil && strings.HasPrefix(r.Host, "localhost") {
			proto = "http"
		}
	}

	host := firstForwardedValue(r.Header.Get("X-Forwarded-Host"))
	if host == "" {
		host = r.Host
	}

	return fmt.Sprintf("%s://%s/target", proto, host)
}

func firstForwardedValue(value string) string {
	if value == "" {
		return ""
	}
	return strings.TrimSpace(strings.Split(value, ",")[0])
}

func writeJSON(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(value); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
	}
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	server := newDstatServer("./public")
	addr := ":" + port

	log.Printf("Layer 7 Dstat running on %s", addr)
	log.Printf("Dashboard: http://localhost:%s/", port)
	log.Printf("Target endpoint: http://localhost:%s/target", port)

	if err := http.ListenAndServe(addr, server.routes()); err != nil {
		log.Fatalf("server failed: %v", err)
	}
}
