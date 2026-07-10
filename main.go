package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"sync/atomic"
	"time"
)

type statsResponse struct {
	RequestsPerSecond int64  `json:"requests_per_second"`
	TotalRequests     int64  `json:"total_requests"`
	TargetURL         string `json:"target_url"`
}

type dstatServer struct {
	publicDir    string
	requestCount atomic.Int64
	currentRPS   atomic.Int64
	total        atomic.Int64
}

func newDstatServer(publicDir string) *dstatServer {
	server := &dstatServer{publicDir: publicDir}
	go server.calculateRPS()
	return server
}

func (s *dstatServer) calculateRPS() {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	for range ticker.C {
		s.currentRPS.Store(s.requestCount.Swap(0))
	}
}

func (s *dstatServer) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", s.health)
	mux.HandleFunc("/api/stats", s.stats)
	mux.HandleFunc("/target", s.target)
	mux.Handle("/", s.countedDashboard(http.FileServer(http.Dir(s.publicDir))))
	return mux
}

func (s *dstatServer) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, map[string]bool{"ok": true})
}

func (s *dstatServer) stats(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	writeJSON(w, statsResponse{
		RequestsPerSecond: s.currentRPS.Load(),
		TotalRequests:     s.total.Load(),
		TargetURL:         publicTargetURL(r),
	})
}

func (s *dstatServer) target(w http.ResponseWriter, _ *http.Request) {
	s.countRequest()
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("OK"))
}

func (s *dstatServer) countedDashboard(next http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// API polling and healthchecks are excluded so they do not inflate RPS.
		// Requests to "/" are counted because, in real L7 tests, traffic often hits the domain root.
		if shouldCountPath(r.URL.Path) {
			s.countRequest()
		}
		next.ServeHTTP(w, r)
	}
}

func (s *dstatServer) countRequest() {
	s.requestCount.Add(1)
	s.total.Add(1)
}

func shouldCountPath(path string) bool {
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
