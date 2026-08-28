import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { UserRole } from '@freitty/contracts';
import { OrdersController } from '../../orders/orders.controller';
import { RolesGuard } from './roles.guard';

// Exercised against the real controller handlers so the test fails if the @Roles decorator is
// ever dropped from a route, not just if the guard logic regresses.
function contextFor(handler: (...args: never[]) => unknown, role: UserRole | undefined): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => OrdersController,
    switchToHttp: () => ({ getRequest: () => (role ? { user: { role } } : {}) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('lets an ADMIN add a supply', () => {
    expect(guard.canActivate(contextFor(OrdersController.prototype.addSupply, 'ADMIN'))).toBe(true);
  });

  it('forbids a DISPATCHER from adding a supply', () => {
    expect(() => guard.canActivate(contextFor(OrdersController.prototype.addSupply, 'DISPATCHER'))).toThrow(
      ForbiddenException,
    );
  });

  it('leaves un-annotated routes open to any authenticated role', () => {
    for (const role of ['ADMIN', 'DISPATCHER'] as UserRole[]) {
      expect(guard.canActivate(contextFor(OrdersController.prototype.addComment, role))).toBe(true);
      expect(guard.canActivate(contextFor(OrdersController.prototype.addOperation, role))).toBe(true);
      expect(guard.canActivate(contextFor(OrdersController.prototype.changeStatus, role))).toBe(true);
      expect(guard.canActivate(contextFor(OrdersController.prototype.share, role))).toBe(true);
      expect(guard.canActivate(contextFor(OrdersController.prototype.bolPdf, role))).toBe(true);
    }
  });

  it('forbids a request with no authenticated role on a @Roles route', () => {
    expect(() => guard.canActivate(contextFor(OrdersController.prototype.addSupply, undefined))).toThrow(
      ForbiddenException,
    );
  });
});
