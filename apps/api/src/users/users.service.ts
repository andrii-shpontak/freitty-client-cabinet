import { Injectable, NotFoundException } from '@nestjs/common';
import type { UserDto } from '@freitty/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { toUserDto } from './user-dto.mapper';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getUserDto(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { company: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return toUserDto(user);
  }
}
