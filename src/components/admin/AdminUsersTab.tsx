"use client";

import { useMemo, useState } from "react";
import { Plus, Save, Search, Trash2, Users, X } from "lucide-react";
import {
  USER_ROLE_LABELS,
  type UserRecord,
  type UserRole,
} from "@/domain/user-types";

interface AdminUsersTabProps {
  initialUsers: UserRecord[];
  provinces: string[];
  onNotify: (type: "success" | "error", text: string) => void;
}

export function AdminUsersTab({
  initialUsers,
  provinces,
  onNotify,
}: AdminUsersTabProps) {
  const [users, setUsers] = useState<UserRecord[]>(initialUsers);
  const [roleTab, setRoleTab] = useState<"all" | UserRole>("all");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const roleCounts = useMemo(() => {
    const counts: Record<"all" | UserRole, number> = {
      all: users.length,
      admin: 0,
      nbtc_officer: 0,
      control_association: 0,
      applicant: 0,
    };
    for (const u of users) {
      if (u.role in counts) counts[u.role] += 1;
    }
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleTab !== "all" && u.role !== roleTab) return false;
      if (!q) return true;
      const haystack = [
        u.name,
        u.email,
        u.callsign,
        u.associationName,
        u.associationEmail,
        u.provider,
        u.assignedProvinces.join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [users, roleTab, search]);

  // New local user form
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("control_association");
  const [creating, setCreating] = useState(false);

  const updateLocal = (id: number, updater: (u: UserRecord) => UserRecord) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? updater(u) : u)));
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail,
          name: newName,
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "สร้างบัญชีไม่สำเร็จ");
        return;
      }
      setUsers((prev) => [data.user, ...prev]);
      setNewEmail("");
      setNewName("");
      setNewPassword("");
      setEditingId(data.user.id);
      onNotify("success", `สร้างบัญชี ${data.user.email} เรียบร้อยแล้ว`);
    } catch {
      onNotify("error", "ไม่สามารถสร้างบัญชีได้");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveUser = async (user: UserRecord) => {
    setSavingId(user.id);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: user.id,
          name: user.name,
          email: user.email,
          callsign: user.callsign,
          role: user.role,
          assignedProvinces: user.assignedProvinces,
          associationName: user.associationName,
          associationEmail: user.associationEmail,
          active: user.active,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "บันทึกสิทธิ์ผู้ใช้ไม่สำเร็จ");
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? data.user : u)),
      );
      onNotify("success", `บันทึกสิทธิ์ของ ${user.name} เรียบร้อยแล้ว`);
    } catch {
      onNotify("error", "บันทึกไม่สำเร็จ");
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteUser = async (id: number, name: string) => {
    try {
      const res = await fetch(`/api/admin/users?id=${id}`, { method: "DELETE" });
      if (!res.ok) {
        onNotify("error", "ลบบัญชีไม่สำเร็จ");
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== id));
      onNotify("success", `ลบบัญชี ${name} แล้ว`);
    } catch {
      onNotify("error", "ลบบัญชีไม่สำเร็จ");
    }
  };

  const toggleProvince = (user: UserRecord, prov: string) => {
    const exists = user.assignedProvinces.includes(prov);
    const next = exists
      ? user.assignedProvinces.filter((p) => p !== prov)
      : [...user.assignedProvinces, prov];
    updateLocal(user.id, (u) => ({ ...u, assignedProvinces: next }));
  };

  const inputClass =
    "w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100";

  return (
    <section className="space-y-5">
      {/* Create Local User Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            เพิ่มบัญชีผู้ใช้ใหม่ (หรือปรับสิทธิ์จากผู้ใช้ที่ Login ด้วย LINE / Google ด้านล่าง)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            ทุกคนที่ Login ด้วย LINE หรือ Google ครั้งแรกจะเป็น Applicant อัตโนมัติ จากนั้น Admin สามารถปรับเป็น Control Association (ผูกจังหวัด) หรือ NBTC Officer ได้ทันที
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="ชื่อ / ชื่อสมาคมฯ"
            className={inputClass}
          />
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="อีเมล"
            className={inputClass}
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="รหัสผ่าน (อย่างน้อย 6 ตัว)"
            className={inputClass}
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            className={inputClass}
          >
            {(Object.entries(USER_ROLE_LABELS) as [UserRole, string][]).map(
              ([role, label]) => (
                <option key={role} value={role}>
                  {label}
                </option>
              ),
            )}
          </select>
          <button
            type="button"
            disabled={creating}
            onClick={handleCreate}
            className="h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? "กำลังสร้าง..." : "เพิ่มบัญชี"}</span>
          </button>
        </div>
      </div>

      {/* Users List with Role Tabs & Real-time Search */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
          {/* Role Group Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                ["all", "ทั้งหมด"],
                ["admin", "ผู้ดูแลระบบ"],
                ["nbtc_officer", "เจ้าหน้าที่ กสทช."],
                ["control_association", "สมาคมฯ ควบคุมข่าย"],
                ["applicant", "ผู้ขอรับอนุญาต"],
              ] as const
            ).map(([tabId, label]) => {
              const active = roleTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setRoleTab(tabId)}
                  className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                    active
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-white dark:bg-slate-900 text-slate-500"
                    }`}
                  >
                    {roleCounts[tabId]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ, อีเมล, Callsign, ชื่อสมาคมฯ, จังหวัด, Google/LINE..."
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600"
                  aria-label="ล้างคำค้นหา"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="text-xs text-slate-500 shrink-0">
              แสดง <strong className="font-mono">{filteredUsers.length}</strong> จาก{" "}
              <span className="font-mono">{users.length}</span> บัญชี
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredUsers.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              {users.length === 0
                ? "ยังไม่มีบัญชีผู้ใช้ในฐานข้อมูล"
                : "ไม่พบบัญชีผู้ใช้ที่ตรงกับเงื่อนไขการค้นหา"}
            </div>
          ) : (
            filteredUsers.map((u) => {
              const isEditing = editingId === u.id;
              return (
                <div key={u.id} className="p-4 sm:px-5 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{u.name}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono uppercase">
                          {u.provider}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 font-medium">
                          {USER_ROLE_LABELS[u.role]}
                        </span>
                        {!u.active && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                            ปิดใช้งาน
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {u.email || "(ยังไม่ได้ระบุอีเมล)"}{" "}
                        {u.assignedProvinces.length > 0 && (
                          <span>
                            · จังหวัดที่ดูแล: {u.assignedProvinces.join(", ")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingId(isEditing ? null : u.id)
                        }
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {isEditing ? "ซ่อน" : "ตั้งค่าสิทธิ์ / จังหวัด"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u.id, u.name)}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="ลบบัญชี"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            บทบาท (Role)
                          </label>
                          <select
                            value={u.role}
                            onChange={(e) =>
                              updateLocal(u.id, (cur) => ({
                                ...cur,
                                role: e.target.value as UserRole,
                              }))
                            }
                            className={inputClass}
                          >
                            {(
                              Object.entries(USER_ROLE_LABELS) as [
                                UserRole,
                                string,
                              ][]
                            ).map(([role, label]) => (
                              <option key={role} value={role}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            อีเมล (ใช้รับแจ้งเตือน/ส่งใบอนุญาต)
                          </label>
                          <input
                            type="email"
                            value={u.email}
                            onChange={(e) =>
                              updateLocal(u.id, (cur) => ({
                                ...cur,
                                email: e.target.value,
                              }))
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            Callsign
                          </label>
                          <input
                            type="text"
                            value={u.callsign}
                            onChange={(e) =>
                              updateLocal(u.id, (cur) => ({
                                ...cur,
                                callsign: e.target.value.toUpperCase(),
                              }))
                            }
                            className={`${inputClass} font-mono uppercase`}
                          />
                        </div>
                      </div>

                      {u.role === "control_association" && (
                        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">
                                ชื่อสมาคมวิทยุสมัครเล่นควบคุมข่าย (เติมในส่วนที่ 9 อัตโนมัติ)
                              </label>
                              <input
                                type="text"
                                value={u.associationName}
                                onChange={(e) =>
                                  updateLocal(u.id, (cur) => ({
                                    ...cur,
                                    associationName: e.target.value,
                                  }))
                                }
                                placeholder="เช่น สมาคมวิทยุสมัครเล่นจังหวัดชลบุรี"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">
                                อีเมลทางการของสมาคมฯ (สำหรับรับแจ้งคำขอและสำเนาใบอนุญาต)
                              </label>
                              <input
                                type="email"
                                value={u.associationEmail}
                                onChange={(e) =>
                                  updateLocal(u.id, (cur) => ({
                                    ...cur,
                                    associationEmail: e.target.value,
                                  }))
                                }
                                placeholder="association@example.com"
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1.5">
                              จังหวัดที่รับผิดชอบ ({u.assignedProvinces.length} จังหวัด)
                            </label>
                            <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {provinces.map((prov) => {
                                const checked =
                                  u.assignedProvinces.includes(prov);
                                return (
                                  <label
                                    key={prov}
                                    className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs cursor-pointer ${
                                      checked
                                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200 font-medium"
                                        : "hover:bg-slate-50 dark:hover:bg-slate-800"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleProvince(u, prov)}
                                    />
                                    <span className="truncate">{prov}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2">
                        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={u.active}
                            onChange={(e) =>
                              updateLocal(u.id, (cur) => ({
                                ...cur,
                                active: e.target.checked,
                              }))
                            }
                          />
                          <span>เปิดใช้งานบัญชีนี้</span>
                        </label>

                        <button
                          type="button"
                          disabled={savingId === u.id}
                          onClick={() => handleSaveUser(u)}
                          className="h-8 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                            {savingId === u.id ? "กำลังบันทึก..." : "บันทึกสิทธิ์"}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
