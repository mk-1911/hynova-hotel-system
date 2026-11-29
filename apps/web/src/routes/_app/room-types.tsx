import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader } from "@/components/app/page-header";
import { NewRoomTypeDialog } from "@/components/app/create-dialogs";
import { DeactivateRoomTypeButton, EditRoomTypeDialog } from "@/components/app/manage-dialogs";
import { useSession } from "@/lib/session";
import { Skeleton } from "@/components/ui/skeleton";
import { roomService } from "@/services/api";
import { money } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { hasPermissionCode } from "@/lib/navigation";

export const Route = createFileRoute("/_app/room-types")({
  head: pageHead("Room types", "Room categories, capacity and base rates."),
  component: () => (
    <RoleGate permission="rooms">
      <Page />
    </RoleGate>
  ),
});

function Page() {
  const { user } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ["room-types", user?.hotelId],
    queryFn: roomService.types,
  });
  const { data: rooms = [] } = useQuery({
    queryKey: ["rooms", user?.hotelId],
    queryFn: roomService.list,
  });
  return (
    <>
      <PageHeader
        eyebrow="Property"
        title="Room types"
        description="Categories, guest capacity and nightly base rates."
        actions={
          user && hasPermissionCode(user, "rooms.manage") ? <NewRoomTypeDialog /> : undefined
        }
      />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {isLoading
          ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)
          : data?.map((rt) => (
              <article
                key={rt.id}
                className="flex flex-col rounded-xl border bg-card p-6 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-gold/40 hover:shadow-elevated"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-2xl font-semibold">{rt.name}</h3>
                  <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
                    <span className="font-numbers">
                      {`${rooms.filter((room) => room.typeId === rt.id).length} rooms`}
                    </span>
                  </span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{rt.description}</p>
                <div className="mt-4 flex gap-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-4 w-4" />
                    <span className="font-numbers">{`${rt.capacity} guests`}</span>
                  </span>
                </div>
                <div className="mt-auto flex items-end justify-between border-t pt-4 mt-6">
                  <div>
                    <p className="text-xs text-muted-foreground">From</p>
                    <p className="font-numbers text-3xl font-semibold">
                      {money(rt.baseRate)}
                      <span className="text-sm font-normal text-muted-foreground"> /night</span>
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
                  <EditRoomTypeDialog roomType={rt} />
                  <DeactivateRoomTypeButton roomType={rt} />
                </div>
              </article>
            ))}
      </div>
    </>
  );
}
