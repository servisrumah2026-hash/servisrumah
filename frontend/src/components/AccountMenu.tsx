import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, ChevronDown, KeyRound, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { UserAvatar, uploadPhoto } from "@/components/UserAvatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { apiErrorMessage, apiPut } from "@/lib/api";
import { endSession } from "@/lib/session";
import { staffLoginPath } from "@/lib/staffLogin";
import type { PhotoUpdate, TechnicianUser } from "@/lib/servis";

const ROLE_LABEL = { superadmin: "Super admin", operator: "Operator", technician: "Teknisi", assessor: "Asesor" } as const;

/** Top-right account menu for staff: photo, name, role, change photo, change password, sign out. */
export function AccountMenu({ user, onChangePassword }: { user: TechnicianUser; onChangePassword: () => void }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationFn: async (file: File | null) => apiPut<TechnicianUser>("/auth/me/photo", { photo_id: file ? (await uploadPhoto(file)).id : null } satisfies PhotoUpdate),
    onSuccess: (updated) => {
      queryClient.setQueryData(["auth", "me"], updated);
      void queryClient.invalidateQueries({ queryKey: ["operator-accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["superadmin-operators"] });
      toast.success(updated.photo_url ? "Foto akun diperbarui" : "Foto akun dihapus");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Foto gagal disimpan")),
  });
  const role = ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] ?? user.role;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 shadow-sm transition-[box-shadow,border-color] duration-150 hover:border-[#0F52BA]/40 hover:shadow-md" data-testid="account-menu-trigger">
            <UserAvatar name={user.name} photoUrl={user.photo_url} size="sm" testId="account-menu-avatar" />
            <span className="hidden text-left leading-tight sm:block">
              <span className="block max-w-36 truncate text-sm font-semibold text-slate-800" data-testid="technician-user-name">{user.name}</span>
              <span className="block text-[11px] text-slate-500" data-testid="account-menu-role">{role}</span>
            </span>
            <ChevronDown className="size-4 text-slate-400" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64" data-testid="account-menu-content">
          <div className="flex items-center gap-3 px-2 py-2">
            <UserAvatar name={user.name} photoUrl={user.photo_url} size="md" testId="account-menu-large-avatar" />
            <span className="min-w-0">
              <span className="block truncate font-semibold text-slate-900">{user.name}</span>
              <span className="block truncate text-xs font-normal text-slate-500">{user.email}</span>
              <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{role}</span>
            </span>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => input.current?.click()} disabled={save.isPending} data-testid="account-menu-change-photo"><Camera className="size-4" />{user.photo_url ? "Ganti foto" : "Tambah foto"}</DropdownMenuItem>
          {user.photo_url && <DropdownMenuItem onClick={() => save.mutate(null)} disabled={save.isPending} data-testid="account-menu-remove-photo"><Trash2 className="size-4" />Hapus foto</DropdownMenuItem>}
          <DropdownMenuItem onClick={onChangePassword} data-testid="technician-change-password-button"><KeyRound className="size-4" />Ganti kata sandi</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => void endSession(staffLoginPath())} variant="destructive" data-testid="technician-logout-button"><LogOut className="size-4" />Keluar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) save.mutate(file); event.target.value = ""; }} data-testid="account-menu-file-input" />
    </>
  );
}
