import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Notice } from "./ui";

// 관리자 화면을 감쌉니다. 실제 권한은 서버와 DB가 다시 확인합니다(여기는 화면 안내용).
export default function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  if (loading) return <Notice role="status">로그인 상태를 확인하는 중...</Notice>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin()) return <Notice>이 화면은 관리자만 볼 수 있습니다.</Notice>;
  return children;
}
