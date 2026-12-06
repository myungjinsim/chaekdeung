import React from "react";
import { HashRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import styled from "@emotion/styled";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { AuthProvider } from "./contexts/AuthContext";
import GlobalStyles from "./styles/GlobalStyles";
import Header from "./components/Header";
import Footer from "./components/Footer";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import AuthCallbackHandler from "./components/AuthCallbackHandler";
import { Notice, Screen, mobile } from "./components/ui";
import { ShelfWaiting } from "./components/shelf/ShelfSkeleton";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import MyShelfPage from "./pages/MyShelfPage";
import HomePage from "./pages/HomePage";
import SharedShelfPage from "./pages/SharedShelfPage";
import ShelfSearchPage from "./pages/ShelfSearchPage";
import QuotesPage from "./pages/QuotesPage";
import FollowingPage from "./pages/FollowingPage";
import BooksPage from "./pages/BooksPage";
import BookPage from "./pages/BookPage";
import PopularPage from "./pages/PopularPage";
import ActivityPage from "./pages/ActivityPage";
import AccountPage from "./pages/AccountPage";
import AdminPage from "./pages/admin/AdminPage";
import WelcomePage from "./pages/WelcomePage";
import SpineSubmitPage from "./pages/SpineSubmitPage";
import { usePhone } from "./utils/useMedia";
import usePageTitle from "./utils/usePageTitle";
import theme from "./styles/theme";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
});

// 휴대폰에서 아래 탭이 있는 화면: 탭이 내용을 가리지 않게 그만큼 비워 두고, 화면 높이 계산에 탭 높이를 알려 줍니다.
// (로그인·가입·책장 만들기 화면에는 탭이 없으므로 이 값이 0으로 남아 화면이 끝까지 찹니다.)
const Tabbed = styled.div`
  ${mobile} {
    --tabbar: ${theme.layout.tabbar}px;
    --shelf-foot: ${theme.layout.feedHint}px;
    padding-bottom: var(--tabbar);
  }
`;
// 없는 주소로 들어왔을 때
function NotFound() {
  usePageTitle("찾는 화면이 없습니다");
  return <Notice>찾는 화면이 없습니다.</Notice>;
}

// 로그인·회원가입·책장 만들기 화면은 로고만 있는 머리를 스스로 그리고, 나머지 화면에는 메뉴와 아래 표기를 둡니다.
function Chrome({ children }) {
  const { pathname } = useLocation();
  // 휴대폰 첫 화면은 책장 하나가 화면 하나를 채우고 위아래로 넘겨 보므로, 아래 표기를 두지 않습니다(다른 화면에는 그대로 있습니다).
  const feed = usePhone() && pathname === "/";
  if (["/login", "/register", "/welcome"].includes(pathname)) return children;
  return (
    <Tabbed>
      <Header />
      {children}
      {!feed && <Footer />}
    </Tabbed>
  );
}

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
          <Chrome>
          <Routes>
            {/* 누구나 볼 수 있는 화면 */}
            <Route path="/" element={<HomePage />} />
            <Route path="/shelf/:userId" element={<SharedShelfPage />} />
            <Route path="/shelf/:userId/quotes" element={<QuotesPage />} />
            <Route path="/shelves" element={<ShelfSearchPage />} />
            <Route path="/books" element={<BooksPage />} />
            <Route path="/book/:id" element={<BookPage />} />
            <Route path="/popular" element={<PopularPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            {/* 로그인이 필요한 화면 */}
            <Route path="/welcome" element={<ProtectedRoute><WelcomePage /></ProtectedRoute>} />
            <Route
              path="/my"
              element={
                <ProtectedRoute
                  fallback={
                    <Screen>
                      <ShelfWaiting headLabel="내 책장" label="로그인 상태를 확인하는 중" />
                    </Screen>
                  }
                >
                  <MyShelfPage />
                </ProtectedRoute>
              }
            />
            <Route path="/my/quotes" element={<ProtectedRoute><QuotesPage mine /></ProtectedRoute>} />
            <Route path="/book/:id/spine" element={<ProtectedRoute><SpineSubmitPage /></ProtectedRoute>} />
            <Route path="/following" element={<ProtectedRoute><FollowingPage /></ProtectedRoute>} />
            <Route path="/activity" element={<ProtectedRoute><ActivityPage /></ProtectedRoute>} />
            <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
            {/* 관리자만 */}
            <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Chrome>
          <ToastContainer position="bottom-right" autoClose={2800} hideProgressBar closeOnClick theme="light" />
        </HashRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
