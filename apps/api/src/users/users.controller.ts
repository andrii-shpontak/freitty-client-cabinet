import { Controller, Get } from '@nestjs/common';
import type { UserDto } from '@freitty/contracts';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser): Promise<UserDto> {
    return this.usersService.getUserDto(user.id);
  }
}
