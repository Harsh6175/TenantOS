import {
  Crown,
  Eye,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Role } from '@/types/saas';

const ROLE_PRESENTATION: Record<string, { Icon: LucideIcon; iconClassName: string }> = {
  Admin: { Icon: Crown, iconClassName: 'bg-brand-tint text-brand-accent' },
  Manager: { Icon: UserCog, iconClassName: 'bg-emerald-50 text-emerald-700' },
  Viewer: { Icon: Eye, iconClassName: 'bg-sky-50 text-sky-700' },
};

const DEFAULT_PRESENTATION = {
  Icon: ShieldCheck,
  iconClassName: 'bg-amber-50 text-amber-700',
};

interface RoleCardProps {
  role: Role;
  memberCount: number;
  selected: boolean;
  canEdit: boolean;
  canDelete?: boolean;
  onSelect: (roleId: string) => void;
  onEditRole: (role: Role) => void;
  onManagePermissions: (role: Role) => void;
  onDeleteRole?: (role: Role) => void;
}

export function RoleCard({
  role,
  memberCount,
  selected,
  canEdit,
  canDelete = false,
  onSelect,
  onEditRole,
  onManagePermissions,
  onDeleteRole,
}: RoleCardProps) {
  const { Icon, iconClassName } = ROLE_PRESENTATION[role.name] || DEFAULT_PRESENTATION;

  return (
    <Card
      className={cn(
        'transition-all',
        selected
          ? 'border-brand-accent bg-brand-tint/70 shadow-sm'
          : 'border-border bg-card hover:bg-muted/40'
      )}
    >
      <div className="p-4">
        <button
          type="button"
          onClick={() => onSelect(role.id)}
          aria-pressed={selected}
          className="w-full rounded-brand text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-brand',
                  iconClassName
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-sm font-semibold">{role.name}</h3>
                  <Badge variant={role.isSystem ? 'secondary' : 'brand'} className="text-[10px]">
                    {role.isSystem ? 'System' : 'Custom'}
                  </Badge>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {role.permissions.length} permissions
                </p>
              </div>
            </div>
          </div>

          <p className="mt-2.5 line-clamp-2 text-xs text-muted-foreground">{role.description}</p>

          <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {memberCount} user{memberCount === 1 ? '' : 's'} assigned
            </span>
          </div>
        </button>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canEdit}
            onClick={() => onEditRole(role)}
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Role
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onManagePermissions(role)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Manage Permissions
          </Button>
          {!role.isSystem && canDelete && onDeleteRole && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto text-red-600 hover:text-red-700"
              onClick={() => onDeleteRole(role)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
