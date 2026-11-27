export type Data = Record<string, any>;
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const res = await fetch("/api" + path, {
    method,
    credentials: "include",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new ApiError(
      res.status,
      data.error?.code || "REQUEST_FAILED",
      data.error?.message || "Permintaan belum berhasil. Coba kembali.",
    );
  return data;
}
export const money = (v: number | string = 0) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(v));
export const date = (v: string, full = false) =>
  new Date(v).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    ...(full ? { year: "numeric", hour: "2-digit", minute: "2-digit" } : {}),
  });
export const labels: Record<string, string> = {
  PENDING_PAYMENT: "Menunggu pembayaran",
  PENDING_RESTAURANT: "Menunggu restoran",
  CONFIRMED: "Diterima restoran",
  PREPARING: "Sedang disiapkan",
  READY_FOR_PICKUP: "Siap dijemput",
  ON_DELIVERY: "Dalam pengiriman",
  COMPLETED: "Selesai",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  PAYMENT_EXPIRED: "Pembayaran berakhir",
  PENDING: "Menunggu",
  PAID: "Lunas",
  FAILED: "Gagal",
  EXPIRED: "Kedaluwarsa",
  REFUNDED: "Dikembalikan",
  PARTIALLY_REFUNDED: "Refund sebagian",
  ACTIVE: "Aktif",
  SUSPENDED: "Ditangguhkan",
  SUCCEEDED: "Berhasil",
  DEAD: "Perlu ditangani",
  CUSTOMER: "Pelanggan",
  MANAGER: "Manajer",
  STAFF: "Staf",
  ADMIN: "Administrator",
};
export const orderSteps = [
  "PENDING_PAYMENT",
  "PENDING_RESTAURANT",
  "CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "ON_DELIVERY",
  "COMPLETED",
];
export const nextStatus: Record<string, string> = {
  PENDING_RESTAURANT: "CONFIRMED",
  CONFIRMED: "PREPARING",
  PREPARING: "READY_FOR_PICKUP",
  READY_FOR_PICKUP: "ON_DELIVERY",
  ON_DELIVERY: "COMPLETED",
};
