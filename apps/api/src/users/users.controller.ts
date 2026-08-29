import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { UserDto } from '@freitty/contracts';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import {
  ApiAuthenticated,
  ApiErrorResponse,
  ApiZodResponse,
} from '../common/swagger/api-zod.decorators';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiAuthenticated()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get the signed-in user profile' })
  @ApiZodResponse({ status: 200, schema: 'UserDto', description: 'The signed-in user.' })
  @ApiErrorResponse(404, 'The token names a user that no longer exists.')
  async me(@CurrentUser() user: AuthenticatedUser): Promise<UserDto> {
    return this.usersService.getUserDto(user.id);
  }
}
