/* eslint-disable react-refresh/only-export-components -- useAuth와 Provider를 함께 제공합니다. */
import React, {
  createContext,
  useState,
  useContext,
  useEffect,
  useCallback,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { shelfAPI, userAPI } from "../services/api";
import { authService } from "../services/auth";
import { supabase } from "../config/supabase";
const AuthContext = createContext();
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider가 필요합니다.");
  return context;
};
const messageOf = (error) =>
  error.response?.data?.message || error.message || "인증 요청에 실패했습니다.";
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  // 브라우저에 저장된 세션을 읽은 결과입니다. 서버가 프로필을 확인해 주기(loading) 전에 먼저 알 수 있어,
  // 첫 화면의 책장처럼 "누가 보는지"만 알면 되는 요청을 기다리지 않고 보낼 때 씁니다.
  //   undefined: 아직 읽는 중 · null: 비회원 · 문자열: 로그인한 회원의 ID
  const [sessionUserId, setSessionUserId] = useState(undefined);
  const queryClient = useQueryClient();
  const checkAuthStatus = useCallback(async () => {
    const profile = await userAPI.me();
    setUser(profile);
    setAuthError("");
    return profile;
  }, []);
  useEffect(() => {
    if (!supabase) {
      setSessionUserId(null);
      setLoading(false);
      return;
    }
    let alive = true;
    let generation = 0;
    let previousUserId;
    const applySession = async (session) => {
      if (!alive) return;
      const ticket = ++generation;
      if (session?.user.id !== previousUserId) {
        queryClient.clear();
        previousUserId = session?.user.id;
      }
      setSessionUserId(session?.user.id ?? null);
      if (!session) {
        setUser(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      // 내 책장은 프로필 확인이 끝나기를 기다리지 않고 함께 받아 둡니다(내 책장 화면이 그만큼 빨리 뜹니다).
      void queryClient.prefetchQuery({ queryKey: ["shelf"], queryFn: shelfAPI.mine });
      try {
        // 브라우저에 세션이 남아 있어도 그것만 믿지 않고, 서버가 토큰을 검증해 돌려준 프로필을 씁니다.
        const profile = await userAPI.me();
        if (alive && ticket === generation) {
          setUser(profile);
          setAuthError("");
        }
      } catch (error) {
        if (alive && ticket === generation) {
          setUser(null);
          setAuthError(messageOf(error));
        }
      } finally {
        if (alive && ticket === generation) setLoading(false);
      }
    };
    // Auth 콜백의 SDK 잠금 밖에서 프로필을 읽습니다.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        void applySession(session);
      }, 0);
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) {
        setAuthError(error.message);
        setSessionUserId(null);
        setLoading(false);
        return;
      }
      void applySession(data.session);
    });
    return () => {
      alive = false;
      generation++;
      subscription.unsubscribe();
    };
  }, [queryClient]);
  const login = async (credentials) => {
    try {
      await authService.login(credentials);
    } catch (error) {
      // 가입 확인 대기 중에는 이메일 링크에 사용할 PKCE 검증값을 유지합니다.
      return { success: false, message: messageOf(error) };
    }
    try {
      await checkAuthStatus();
      return { success: true, message: "로그인되었습니다." };
    } catch (error) {
      await supabase?.auth.signOut({ scope: "local" });
      return { success: false, message: messageOf(error) };
    }
  };
  const register = async (data) => {
    try {
      const result = await authService.register(data);
      if (result.session) await checkAuthStatus();
      return {
        success: true,
        needsConfirmation: !result.session,
        message: result.session
          ? "회원가입이 완료되었습니다."
          : "가입 확인 메일을 확인한 뒤 로그인하세요.",
      };
    } catch (error) {
      return { success: false, message: messageOf(error) };
    }
  };
  const logout = async () => {
    await authService.logout();
    setUser(null);
    setAuthError("");
    // 이전 회원의 화면 데이터가 남지 않게 캐시를 비웁니다.
    queryClient.clear();
  };
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionUserId,
        authError,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        checkAuthStatus,
        isAdmin: () => user?.userType === "admin",
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
