import React from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { AuthProvider } from "./contexts/AuthContext";
import GlobalStyles from "./styles/GlobalStyles";
import Header from "./components/Header";
import Footer from "./components/Footer";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import AuthCallbackHandler from "./components/AuthCallbackHandler";
import { Notice } from "./components/ui";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import MyShelfPage from "./pages/MyShelfPage";
import HomePage from "./pages/HomePage";
import SharedShelfPage from "./pages/SharedShelfPage";
import FollowingPage from "./pages/FollowingPage";
import BooksPage from "./pages/BooksPage";
import BookPage from "./pages/BookPage";
import PopularPage from "./pages/PopularPage";
import ActivityPage from "./pages/ActivityPage";
import AccountPage from "./pages/AccountPage";
import AdminPage from "./pages/AdminPage";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
});

function App() {
  // 소셜 로그인을 마치고 돌아오는 주소는 라우터 밖에서 처리합니다.
  if (window.location.pathname === "/auth/callback") return <AuthCallbackHandler />;
  // /shelf/<회원 ID> 주소로 바로 들어오면 앱 안의 책장 화면으로 옮깁니다.
  const direct = window.location.pathname.match(/^\/shelf\/([^/]+)\/?$/);
  if (direct) {
    window.location.replace(`/#/shelf/${encodeURIComponent(direct[1])}`);
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <HashRouter>
          <GlobalStyles />
          <Header />
          <Routes>
            {/* 누구나 볼 수 있는 화면 */}
            <Route path="/" element={<HomePage />} />
            <Route path="/shelf/:userId" element={<SharedShelfPage />} />
            <Route path="/books" element={<BooksPage />} />
            <Route path="/book/:id" element={<BookPage />} />
            <Route path="/popular" element={<PopularPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            {/* 로그인이 필요한 화면 */}
            <Route path="/my" element={<ProtectedRoute><MyShelfPage /></ProtectedRoute>} />
            <Route path="/following" element={<ProtectedRoute><FollowingPage /></ProtectedRoute>} />
            <Route path="/activity" element={<ProtectedRoute><ActivityPage /></ProtectedRoute>} />
            <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
            {/* 관리자만 */}
            <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
            <Route path="*" element={<Notice>찾는 화면이 없습니다.</Notice>} />
          </Routes>
          <Footer />
          <ToastContainer position="bottom-right" autoClose={2800} hideProgressBar closeOnClick theme="light" />
        </HashRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
