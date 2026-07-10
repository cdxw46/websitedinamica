package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestTargetRequestsAreCounted(t *testing.T) {
	server := newDstatServer("./public")
	handler := server.routes()

	for range 3 {
		request := httptest.NewRequest(http.MethodGet, "/target", nil)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)

		if response.Code != http.StatusOK {
			t.Fatalf("expected /target status 200, got %d", response.Code)
		}
	}

	time.Sleep(1100 * time.Millisecond)

	request := httptest.NewRequest(http.MethodGet, "/api/stats", nil)
	request.Host = "www.dstat.ch"
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)

	var stats statsResponse
	if err := json.NewDecoder(response.Body).Decode(&stats); err != nil {
		t.Fatalf("decode stats: %v", err)
	}

	if stats.TotalRequests != 3 {
		t.Fatalf("expected total requests 3, got %d", stats.TotalRequests)
	}
	if stats.RequestsPerSecond != 3 {
		t.Fatalf("expected rps 3, got %d", stats.RequestsPerSecond)
	}
	if stats.TargetURL != "https://www.dstat.ch/target" {
		t.Fatalf("unexpected target url: %s", stats.TargetURL)
	}
}

func TestDomainRootAndTargetAreCounted(t *testing.T) {
	server := newDstatServer("./public")
	handler := server.routes()

	for _, path := range []string{"/", "/target", "/anything"} {
		request := httptest.NewRequest(http.MethodGet, path, nil)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
	}

	if server.total.Load() != 3 {
		t.Fatalf("expected root/target/anything requests to be counted, got %d", server.total.Load())
	}
}

func TestStatsAndHealthAreNotCounted(t *testing.T) {
	server := newDstatServer("./public")
	handler := server.routes()

	for _, path := range []string{"/api/stats", "/health", "/favicon.ico"} {
		request := httptest.NewRequest(http.MethodGet, path, nil)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
	}

	if server.total.Load() != 0 {
		t.Fatalf("expected API/health requests to be ignored, got %d", server.total.Load())
	}
}

func TestForwardedHostIsUsedForTargetURL(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/stats", nil)
	request.Host = "internal.railway.app"
	request.Header.Set("X-Forwarded-Host", "www.dstat.ch")
	request.Header.Set("X-Forwarded-Proto", "https")

	if got := publicTargetURL(request); got != "https://www.dstat.ch/target" {
		t.Fatalf("unexpected forwarded target URL: %s", got)
	}
}
