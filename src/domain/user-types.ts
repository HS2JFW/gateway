export type UserRole =
  | "admin"
  | "nbtc_officer"
  | "control_association"
  | "applicant";

export type AuthProvider = "local" | "google" | "line";

export interface UserRecord {
  id: number;
  email: string;
  name: string;
  callsign: string;
  role: UserRole;
  provider: AuthProvider;
  providerId: string | null;
  assignedProvinces: string[];
  associationName: string;
  associationEmail: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrator (ผู้ดูแลระบบ)",
  nbtc_officer: "NBTC Officer (เจ้าหน้าที่ กสทช.)",
  control_association: "Control Association (สมาคมฯ ศูนย์ควบคุมข่าย)",
  applicant: "Applicant (ผู้ขอรับอนุญาต)",
};
