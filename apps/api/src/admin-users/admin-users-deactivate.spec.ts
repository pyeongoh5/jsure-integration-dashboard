import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { AdminUsersController } from "./admin-users.controller";
import type { AdminUsersService } from "./admin-users.service";
import type { AuthenticatedUser } from "../auth/strategies/jwt.strategy";

function actor(
  role: AuthenticatedUser["role"],
  id = "owner-1",
): { user: AuthenticatedUser } {
  return { user: { id, email: `${id}@example.com`, role } as AuthenticatedUser };
}

describe("AdminUsersController.deactivate", () => {
  let rejectCalls: string[];
  let controller: AdminUsersController;

  beforeEach(() => {
    rejectCalls = [];
    const service = {
      reject: (id: string) => {
        rejectCalls.push(id);
        return Promise.resolve({ id } as never);
      },
    } as unknown as AdminUsersService;
    controller = new AdminUsersController(service);
  });

  it("OWNER 는 다른 멤버를 탈퇴 처리할 수 있다", async () => {
    await controller.deactivate(actor("OWNER"), "member-1");
    expect(rejectCalls).toEqual(["member-1"]);
  });

  it("ADMIN 은 탈퇴 처리할 수 없다", async () => {
    await expect(
      controller.deactivate(actor("ADMIN", "admin-1"), "member-1"),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(rejectCalls).toEqual([]);
  });

  it("GUEST 는 탈퇴 처리할 수 없다", async () => {
    await expect(
      controller.deactivate(actor("GUEST", "guest-1"), "member-1"),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(rejectCalls).toEqual([]);
  });

  // 자기 자신을 내리면 남은 OWNER 가 없어질 수 있다 — 실행한 OWNER 는 항상 남는다.
  it("자기 자신은 탈퇴 처리할 수 없다", async () => {
    await expect(
      controller.deactivate(actor("OWNER", "owner-1"), "owner-1"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(rejectCalls).toEqual([]);
  });
});
