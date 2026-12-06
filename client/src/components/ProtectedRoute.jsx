import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Notice } from "./ui";

// 로그인이 필요한 화면을 감쌉니다. 로그인 뒤에는 원래 가려던 화면으로 돌아옵니다.
// fallback을 주면 로그인 상태를 확인하는 동안 글자 대신 그 모양을 보여 줍니다(내 책장은 선반 자리 표시).
export default function ProtectedRoute({ children, fallback = null }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return fallback ?? <Notice role="status">로그인 상태를 확인하는 중...</Notice>;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}
