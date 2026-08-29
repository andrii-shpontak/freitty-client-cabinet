import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { UserDto } from '@freitty/contracts';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { schemaRef } from '../common/swagger/api-schemas';
import { ApiErrorResponse, ApiZodResponse } from '../common/swagger/api-zod.decorators';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse({
  description: 'Missing or expired access token.',
  schema: schemaRef('ErrorResponse'),
})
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
