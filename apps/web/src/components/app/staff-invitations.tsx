import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MailPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel } from "@/components/app/page-header";
import { staffService } from "@/services/api";
import { useSession } from "@/lib/session";

export function StaffInvitations() {
  const { user } = useSession();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"manager" | "receptionist">("receptionist");
  const [saving, setSaving] = useState(false);
  const { data = [], isLoading } = useQuery({
    queryKey: ["staff-invitations"],
    queryFn: staffService.invitations,
  });
  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: ["staff-members"],
    queryFn: staffService.members,
  });
  const branchId =
    user?.branchId ??
    (user ? user.hotels.find((h) => h.id === user.hotelId)?.branch_id : undefined);
  const submit = async () => {
    if (!email.trim()) return;
    setSaving(true);
    try {
      await staffService.invite({
        email: email.trim(),
        role_code: role,
        ...(branchId ? { branch_id: branchId } : {}),
      });
      setEmail("");
      await qc.invalidateQueries({ queryKey: ["staff-invitations"] });
      toast.success("Invitation sent by email");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send invitation");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Panel title="Team access">
      <div className="grid gap-4 p-5">
        <p className="text-sm text-muted-foreground">
          Invite a manager or receptionist to this branch. Invitations expire after seven days and
          can only be accepted once.
        </p>
        {!branchId && (
          <p className="rounded-md border border-warning/40 bg-warning/5 p-3 text-xs text-muted-foreground">
            Select a hotel/branch before inviting staff.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="staff-email">Email address</Label>
            <Input
              id="staff-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@example.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="receptionist">Receptionist</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => void submit()} disabled={saving || !email.trim() || !branchId}>
            <MailPlus className="me-2 h-4 w-4" />
            {saving ? "Sending…" : "Send invite"}
          </Button>
        </div>
        <div className="border-t pt-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Users className="h-4 w-4" />
            Team members
          </div>
          {membersLoading ? (
            <p className="text-sm text-muted-foreground">Loading team…</p>
          ) : members.length === 0 ? (
            <p className="text-sm text-muted-foreground">No team members found.</p>
          ) : (
            <ul className="mb-4 divide-y">
              {members.map((member: any) => (
                <li
                  key={member.membership_id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {member.first_name} {member.last_name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {member.email || member.username}
                    </span>
                  </span>
                  {member.role_code === "owner" || member.user_id === user?.id ? (
                    <span className="text-xs capitalize text-muted-foreground">
                      {member.role_name}
                      {member.user_id === user?.id ? " · You" : ""}
                    </span>
                  ) : (
                    <Select
                      value={member.role_code === "front_desk" ? "receptionist" : member.role_code}
                      onValueChange={async (value) => {
                        try {
                          await staffService.updateMemberRole(
                            member.membership_id,
                            value as "manager" | "receptionist",
                          );
                          await qc.invalidateQueries({ queryKey: ["staff-members"] });
                          toast.success("Staff role updated");
                        } catch (error) {
                          toast.error(
                            error instanceof Error ? error.message : "Could not update role",
                          );
                        }
                      }}
                    >
                      <SelectTrigger className="w-36">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manager">Manager</SelectItem>
                        <SelectItem value="receptionist">Receptionist</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            <MailPlus className="h-4 w-4" />
            Recent invitations
          </div>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading invitations…</p>
          ) : data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No invitations yet.</p>
          ) : (
            <ul className="divide-y">
              {data.map((item: any) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  <span className="min-w-0 truncate">{item.invited_email}</span>
                  <span className="text-xs text-muted-foreground">
                    {item.role_name} ·{" "}
                    {item.accepted_at
                      ? "Accepted"
                      : new Date(item.expires_at) < new Date()
                        ? "Expired"
                        : "Pending"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}
