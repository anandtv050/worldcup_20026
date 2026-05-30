import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import "./index.css";
import App from "./App";
import { ToastProvider } from "./components/Toast";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Today from "./pages/Today";
import Upcoming from "./pages/Upcoming";
import MatchDetail from "./pages/MatchDetail";
import Leaderboard from "./pages/Leaderboard";
import Squads from "./pages/Squads";
import Profile from "./pages/Profile";
import Rewards from "./pages/Rewards";
import Shop from "./pages/Shop";

const qc = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<App />}>
              <Route index element={<Today />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/upcoming" element={<Upcoming />} />
              <Route path="/match/:id" element={<MatchDetail />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/squads/*" element={<Squads />} />
              <Route path="/leagues/*" element={<Squads />} />{/* legacy alias */}
              <Route path="/profile" element={<Profile />} />
              <Route path="/rewards" element={<Rewards />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  </React.StrictMode>
);

function NotFound() {
  return (
    <div className="text-center py-20">
      <div className="text-6xl mb-3">🤔</div>
      <h1 className="text-2xl font-bold mb-2">Page not found</h1>
      <p className="text-white/60 mb-4">That URL doesn't lead anywhere.</p>
      <a href="/" className="text-wc-gold underline">Back to today's matches</a>
    </div>
  );
}
