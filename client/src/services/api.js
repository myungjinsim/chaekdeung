import axios from "axios";
import { supabase } from "../config/supabase";
import { apiUrl } from "../config/environment";

// 무료 서버는 한동안 요청이 없으면 잠들고, 깨어나는 첫 요청은 1분 가까이 걸립니다.
// 그 사이에 "연결하지 못했습니다"로 끊지 않도록 넉넉히 기다립니다.
const WAIT_MS = 70000;
// 로그인한 회원의 요청: Supabase 액세스 토큰을 Authorization 헤더에 실어 보냅니다.
const api = axios.create({ baseURL: apiUrl, withCredentials: false, timeout: WAIT_MS });
// 비회원도 볼 수 있는 조회 전용 요청
export const publicApi = axios.create({ baseURL: apiUrl, withCredentials: false, timeout: WAIT_MS });

// 화면이 열리자마자 서버를 한 번 불러 미리 깨워 둡니다. 결과는 쓰지 않고, 실패해도 조용히 넘어갑니다.
export function wakeServer() {
  fetch(`${apiUrl}/health`, { cache: "no-store" }).catch(() => undefined);
}

api.interceptors.request.use(async (config) => {
  // HTTP는 요청마다 따로이므로, 매 요청에 토큰을 제시하고 서버가 검증합니다.
  // getSession()은 저장된 세션을 읽고 필요하면 갱신합니다.
  const { data } = supabase ? await supabase.auth.getSession() : { data: {} };
  if (data.session) config.headers.Authorization = `Bearer ${data.session.access_token}`;
  return config;
});

// 서버가 보낸 안내 문구가 있으면 그것을, 없으면 기본 문구를 error.userMessage에 담습니다.
function explain(error) {
  error.userMessage =
    error.response?.data?.message ||
    error.response?.data?.error?.message ||
    (error.code === "ECONNABORTED" ? "응답이 늦어지고 있습니다. 잠시 후 다시 시도해 주세요." : null) ||
    (error.response ? "요청을 처리하지 못했습니다." : "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  return Promise.reject(error);
}
api.interceptors.response.use((response) => response, explain);
publicApi.interceptors.response.use((response) => response, explain);

export const messageOf = (error) => error?.userMessage || error?.message || "요청을 처리하지 못했습니다.";
const data = (response) => response.data.data;

// 회원: 내 프로필(토큰으로 확인), 프로필 수정, 탈퇴, 그리고 관리자용 회원 관리
export const userAPI = {
  // 지금 쓸 수 있는 로그인 방식(Google·네이버가 연결돼 있는지)
  providers: () => publicApi.get("/api/auth/providers").then(data),
  me: () => api.get("/api/auth/me").then((response) => response.data.data.user),
  updateProfile: (payload) => api.put("/api/users/profile", payload),
  deactivate: () => api.delete("/api/users/account"),
  all: () => api.get("/api/users/all").then((response) => response.data.data.users),
  setType: (userId, userType) => api.put(`/api/users/${userId}/type`, { userType }),
  setActive: (userId, isActive) => api.put(`/api/users/${userId}/active`, { isActive }),
};

export const bookAPI = {
  list: (params) => publicApi.get("/api/books", { params }).then(data),
  popular: (limit = 10) => publicApi.get("/api/books/popular", { params: { limit } }).then(data),
  get: (id) => publicApi.get(`/api/books/${id}`).then(data),
  // 예스24 검색(서버가 대신 요청)
  search: (q) => api.get("/api/books/search", { params: { q } }).then(data),
  update: (id, payload) => api.put(`/api/books/${id}`, payload).then(data),
  remove: (id) => api.delete(`/api/books/${id}`),
};

export const shelfAPI = {
  mine: () => api.get("/api/shelf").then(data),
  add: (payload) => api.post("/api/shelf", payload).then(data),
  setStatus: (id, status) => api.put(`/api/shelf/${id}`, { status }).then(data),
  // 책 순서 바꾸기: 내 책장의 꽂은 책 번호를 원하는 순서대로 모두 보냅니다(한 번의 요청).
  reorder: (itemIds) => api.put("/api/shelf/order", { itemIds }).then(data),
  remove: (id) => api.delete(`/api/shelf/${id}`),
  // 남의 책장(주소 = 책장 주인의 회원 ID): 로그인했으면 토큰을 함께 보내 팔로우 여부를 받습니다.
  byOwner: (ownerId) => api.get(`/api/shelves/${encodeURIComponent(ownerId)}`).then(data),
  // 책장 찾기: 책장 주인의 닉네임 일부로 찾습니다(비회원도 가능).
  search: (q) => api.get("/api/shelves", { params: { q } }).then(data),
  // 첫 화면의 무작위 책장. exclude에는 방금 본 책장의 주인 ID를 넣습니다.
  random: (exclude) => api.get("/api/shelves/random", { params: exclude ? { exclude } : {} }).then(data),
};

export const followAPI = {
  list: () => api.get("/api/follows").then(data),
  follow: (ownerId) => api.post("/api/follows", { ownerId }).then(data),
  unfollow: (id) => api.delete(`/api/follows/${id}`),
};

export const reviewAPI = {
  byBook: (bookId) => publicApi.get("/api/reviews", { params: { bookId } }).then(data),
  recent: () => publicApi.get("/api/reviews").then(data),
  popular: (limit = 10) => publicApi.get("/api/reviews/popular", { params: { limit } }).then(data),
  liked: () => api.get("/api/reviews/liked").then(data),
  create: (payload) => api.post("/api/reviews", payload).then(data),
  update: (id, payload) => api.put(`/api/reviews/${id}`, payload).then(data),
  remove: (id) => api.delete(`/api/reviews/${id}`),
  like: (id) => api.post(`/api/reviews/${id}/like`).then(data),
  unlike: (id) => api.delete(`/api/reviews/${id}/like`).then(data),
};

// 문장 모으기: 책에서 옮겨 적은 문장. 읽기는 누구나, 남기기·지우기·좋아요는 회원.
export const quoteAPI = {
  byBook: (bookId) => publicApi.get("/api/quotes", { params: { bookId } }).then(data),
  // 회원 한 명이 모은 문장. 책장 주인(owner: id, name)과 문장들(quotes, 어느 책인지 포함)을 함께 돌려줍니다.
  byUser: (userId) =>
    publicApi.get("/api/quotes", { params: { userId } }).then((response) => ({ owner: response.data.owner, quotes: response.data.data })),
  liked: () => api.get("/api/quotes/liked").then(data),
  create: (payload) => api.post("/api/quotes", payload).then(data),
  remove: (id) => api.delete(`/api/quotes/${id}`),
  like: (id) => api.post(`/api/quotes/${id}/like`).then(data),
  unlike: (id) => api.delete(`/api/quotes/${id}/like`).then(data),
};

export const recommendationAPI = {
  // 남의 책장(ownerId)에 책(goodsNo)을 메모와 함께 추천합니다.
  create: (payload) => api.post("/api/recommendations", payload).then(data),
  received: () => api.get("/api/recommendations/received").then(data),
  sent: () => api.get("/api/recommendations/sent").then(data),
  shelve: (id) => api.post(`/api/recommendations/${id}/shelve`).then(data),
  giveBack: (id) => api.post(`/api/recommendations/${id}/return`).then(data),
  remove: (id) => api.delete(`/api/recommendations/${id}`),
  // 관리자
  all: () => api.get("/api/recommendations").then(data),
  updateMemo: (id, memo) => api.put(`/api/recommendations/${id}`, { memo }).then(data),
};

export const spineAPI = {
  // 사진 파일 자체를 요청 본문으로 보냅니다. 형식과 크기는 서버가 파일 내용으로 다시 확인합니다.
  upload: (bookId, file) =>
    api
      .post("/api/spine-submissions", file, {
        params: { bookId },
        headers: { "Content-Type": file.type || "application/octet-stream" },
        timeout: 60000,
      })
      .then(data),
  mine: () => api.get("/api/spine-submissions/mine").then(data),
  remove: (id) => api.delete(`/api/spine-submissions/${id}`),
  // 심사 중인 사진은 공개 주소가 없어, 로그인 토큰과 함께 받아 화면에서만 보여 줍니다.
  image: (id) => api.get(`/api/spine-submissions/${id}/image`, { responseType: "blob" }).then((response) => response.data),
  // 관리자
  list: (status) => api.get("/api/spine-submissions", { params: { status } }).then(data),
  approve: (id) => api.post(`/api/spine-submissions/${id}/approve`).then(data),
  reject: (id, reason) => api.put(`/api/spine-submissions/${id}`, { status: "rejected", reason }).then(data),
};

export default api;
