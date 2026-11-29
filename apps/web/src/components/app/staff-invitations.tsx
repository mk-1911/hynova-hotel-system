import { queryKeys } from "@/services/query-keys";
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
import { useI18n } from "@/lib/i18n";

type StaffRole = "manager" | "receptionist";

type StaffMember = {
  membership_id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  username?: string | null;
  role_code: string;
  role_name: string;
};

type StaffInvitation = {
  id: string;
  invited_email: string;
  role_name: string;
  accepted_at?: string | null;
  expires_at: string;
};

export function StaffInvitations() {
  const { user } = useSession();
  const { tx } = useI18n();
  const qc = useQueryClient();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("receptionist");
  const [saving, setSaving] = useState(false);

  const { data: invitations = [], isLoading } = useQuery({
    queryKey: queryKeys.staffInvitations.all,
    queryFn: () => staffService.invitations(),
  });

  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: queryKeys.staffMembers.all,
    queryFn: () => staffService.members(),
  });

  const branchId =
    user?.branchId ??
    (user ? user.hotels.find((hotel) => hotel.id === user.hotelId)?.branch_id : undefined);

  const submit = async () => {
    const normalizedEmail = email.trim();

    if (!normalizedEmail || !branchId || saving) return;

    setSaving(true);

    try {
      await staffService.invite({
        email: normalizedEmail,
        role_code: role,
        branch_id: branchId,
      });

      setEmail("");

      await qc.invalidateQueries({
        queryKey: queryKeys.staffInvitations.all,
      });

      toast.success(tx("Invitation sent by email"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx("Could not send invitation"));
    } finally {
      setSaving(false);
    }
  };

  const updateRole = async (member: StaffMember, nextRole: StaffRole) => {
    try {
      await staffService.updateMemberRole(member.membership_id, nextRole);

      await qc.invalidateQueries({
        queryKey: queryKeys.staffMembers.all,
      });

      toast.success(tx("Staff role updated"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx("Could not update role"));
    }
  };

  const invitationStatus = (item: StaffInvitation) => {
    if (item.accepted_at) return tx("Accepted");

    if (new Date(item.expires_at).getTime() < Date.now()) {
      return tx("Expired");
    }

    return tx("Pending");
  };

  return (
    <Panel title="Team access">
      <div className="grid gap-5 p-4 sm:p-5">
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
          {tx(
            "Invite a manager or receptionist to this branch. Invitations expire after seven days and can only be accepted once.",
          )}
        </p>

        {!branchId && (
          <p className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-xs leading-5 text-muted-foreground">
            {tx("Select a hotel/branch before inviting staff.")}
          </p>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end"
        >
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="staff-email">{tx("Email address")}</Label>
            <Input
              id="staff-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="colleague@example.com"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label>{tx("Role")}</Label>
            <Select value={role} onValueChange={(value) => setRole(value as StaffRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manager">{tx("Manager")}</SelectItem>
                <SelectItem value="receptionist">{tx("Receptionist")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            type="submit"
            disabled={saving || !email.trim() || !branchId}
            className="w-full sm:w-auto"
          >
            <MailPlus className="me-2 h-4 w-4" />
            {tx(saving ? "Sending…" : "Send invite")}
          </Button>
        </form>

        <div className="border-t pt-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Users className="h-4 w-4 text-gold" />
            {tx("Team members")}
          </div>

          {membersLoading ? (
            <p className="py-3 text-sm text-muted-foreground">{tx("Loading team…")}</p>
          ) : members.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              {tx("No team members found.")}
            </p>
          ) : (
            <ul className="mb-5 divide-y divide-border/60">
              {(members as StaffMember[]).map((member) => {
                const isOwner = member.role_code === "owner";
                const isCurrentUser = member.user_id === user?.id;
                const currentRole =
                  member.role_code === "front_desk" ? "receptionist" : member.role_code;

                return (
                  <li
                    key={member.membership_id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {member.first_name} {member.last_name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {member.email || member.username}
                      </p>
                    </div>

                    {isOwner || isCurrentUser ? (
                      <span className="text-xs text-muted-foreground">
                        {tx(member.role_name)}
                        {isCurrentUser ? ` · ${tx("You")}` : ""}
                      </span>
                    ) : (
                      <Select
                        value={currentRole}
                        onValueChange={(value) => void updateRole(member, value as StaffRole)}
                      >
                        <SelectTrigger
                          className="w-36"
                          aria-label={`${tx("Role")}: ${member.first_name}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="manager">{tx("Manager")}</SelectItem>
                          <SelectItem value="receptionist">{tx("Receptionist")}</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <MailPlus className="h-4 w-4 text-gold" />
            {tx("Recent invitations")}
          </div>

          {isLoading ? (
            <p className="py-3 text-sm text-muted-foreground">{tx("Loading invitations…")}</p>
          ) : invitations.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              {tx("No invitations yet.")}
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {(invitations as StaffInvitation[]).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <span className="min-w-0 truncate text-sm">{item.invited_email}</span>

                  <span className="text-xs text-muted-foreground">
                    {tx(item.role_name)} · {invitationStatus(item)}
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
