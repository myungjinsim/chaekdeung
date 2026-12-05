import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Notice } from "./ui";

// 로그인이 필요한 화면을 감쌉니다. 로그인 뒤에는 원래 가려던 화면으로 돌아옵니다.
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Notice role="status">로그인 상태를 확인하는 중...</Notice>;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}
