import HttpError from "./httpError";

export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HttpError(400, "JSON 객체를 입력하세요.");
  return value as Record<string, unknown>;
}
export function textField(
  value: unknown,
  field: string,
  required = false,
  max = 2000,
): string {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `'${field}' 값을 입력하세요.`);
    return "";
  }
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  ) {
    throw new HttpError(400, `'${field}' 값이 올바르지 않습니다.`);
  }
  return value.trim();
}
// 정수 입력. 값이 없으면 null을 돌려줍니다.
export function intField(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | null {
  if (value === undefined || value === null || value === "") return null;
  const number = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  if (typeof number !== "number" || !Number.isInteger(number) || number < min || number > max)
    throw new HttpError(400, `'${field}' 값은 ${min}~${max} 사이의 정수여야 합니다.`);
  return number;
}
export function numericId(value: unknown): number {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new HttpError(400, "ID는 양의 정수여야 합니다.");
  return Number(value);
}
export function uuid(value: string): string {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new HttpError(400, "사용자 ID가 올바르지 않습니다.");
  return value;
}
// ?limit= 같은 쿼리 숫자. 범위를 벗어나면 400입니다.
export function limitQuery(value: unknown, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max)
    throw new HttpError(400, `limit은 1~${max} 사이의 정수여야 합니다.`);
  return Number(value);
}
