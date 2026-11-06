import { Route, Routes } from "react-router-dom";
import { App } from "./App";
import { Landing } from "./Landing";

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/dashboard" element={<App />} />
    </Routes>
  );
}
