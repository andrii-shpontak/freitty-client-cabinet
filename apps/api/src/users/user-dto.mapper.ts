import type { Company, User } from '@prisma/client';
import type { UserDto } from '@freitty/contracts';

/** Shared by AuthService (token issuance) and UsersService (/users/me) so the DTO shape lives once. */
export function toUserDto(user: User & { company: Company }): UserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    shortCode: user.shortCode,
    role: user.role,
    avatarUrl: user.avatarUrl ?? null,
    companyName: user.company.name,
  };
}
