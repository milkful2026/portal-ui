import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import Paper from '@mui/material/Paper';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import useMediaQuery from '@mui/material/useMediaQuery';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckIcon from '@mui/icons-material/Check';
import LockIcon from '@mui/icons-material/Lock';
import { useSnackbar } from 'notistack';
import { AdminRoleDefinition, ApiError, PageOption } from '../../api/types';
import { useDeleteRoleMutation, useRolesQuery } from './hooks';
import RoleFormDialog from './RoleFormDialog';

function editBlockedReason(role: AdminRoleDefinition): string | null {
  return role.isSystem ? 'SuperAdmin always has every page and cannot be changed.' : null;
}

function deleteBlockedReason(role: AdminRoleDefinition): string | null {
  if (role.isSystem) return 'SuperAdmin cannot be deleted.';
  if (role.userCount > 0) {
    return `Assigned to ${role.userCount} user${role.userCount === 1 ? '' : 's'}. Remove it from them first.`;
  }
  return null;
}

/** Icon button that explains, on hover, why it's disabled. */
function ActionButton({
  label,
  blockedReason,
  onClick,
  children,
}: {
  label: string;
  blockedReason: string | null;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip title={blockedReason ?? label}>
      <span>
        <IconButton aria-label={label} disabled={Boolean(blockedReason)} onClick={onClick} size="small">
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function RoleName({ role }: { role: AdminRoleDefinition }) {
  return (
    <Box>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <Typography variant="subtitle2" component="span">
          {role.name}
        </Typography>
        {role.isSystem && <LockIcon fontSize="inherit" color="action" aria-label="Built-in role" />}
      </Stack>
      {role.description && (
        <Typography variant="body2" color="text.secondary">
          {role.description}
        </Typography>
      )}
    </Box>
  );
}

export default function RolesPage() {
  const { data, isLoading, isError, refetch } = useRolesQuery();
  const deleteMutation = useDeleteRoleMutation();
  const { enqueueSnackbar } = useSnackbar();
  const isMobile = useMediaQuery('(max-width:599px)');

  const [addOpen, setAddOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<AdminRoleDefinition | null>(null);
  const [deletingRole, setDeletingRole] = useState<AdminRoleDefinition | null>(null);

  const roles = data?.items ?? [];
  const pageOptions: PageOption[] = data?.pages ?? [];
  const pageLabel = (key: string) => pageOptions.find((p) => p.key === key)?.label ?? key;

  async function confirmDelete() {
    if (!deletingRole) return;
    try {
      await deleteMutation.mutateAsync(deletingRole.id);
      enqueueSnackbar(`Role "${deletingRole.name}" deleted.`, { variant: 'success' });
      setDeletingRole(null);
    } catch (err) {
      enqueueSnackbar(err instanceof ApiError ? err.message : 'Something went wrong. Try again.', {
        variant: 'error',
      });
    }
  }

  const actions = (role: AdminRoleDefinition) => (
    <Stack direction="row" spacing={0.5}>
      <ActionButton label={`Edit ${role.name}`} blockedReason={editBlockedReason(role)} onClick={() => setEditingRole(role)}>
        <EditIcon fontSize="small" />
      </ActionButton>
      <ActionButton
        label={`Delete ${role.name}`}
        blockedReason={deleteBlockedReason(role)}
        onClick={() => setDeletingRole(role)}
      >
        <DeleteIcon fontSize="small" />
      </ActionButton>
    </Stack>
  );

  return (
    <Box>
      <Stack
        direction="row"
        sx={{ mb: 1, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}
      >
        <Typography variant="h1" component="h1">
          Roles &amp; Access
        </Typography>
        <Button variant="contained" onClick={() => setAddOpen(true)} disabled={!data}>
          Add Role
        </Button>
      </Stack>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Choose which pages each role can open. A user can open every page any of their roles allows. Assign roles on
        the Users page.
      </Typography>

      {isLoading && (
        <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={24} />
          <Typography>Loading roles…</Typography>
        </Box>
      )}

      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              Retry
            </Button>
          }
        >
          Something went wrong. Try again.
        </Alert>
      )}

      {data && isMobile && (
        <Stack spacing={2}>
          {roles.map((role) => (
            <Card key={role.id} variant="outlined">
              <CardContent>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                  <RoleName role={role} />
                  {actions(role)}
                </Stack>
                <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', mt: 1.5 }}>
                  {role.isSystem ? (
                    <Chip label="All pages" size="small" color="primary" />
                  ) : role.pages.length === 0 ? (
                    <Chip label="Dashboard only" size="small" variant="outlined" />
                  ) : (
                    role.pages.map((p) => <Chip key={p} label={pageLabel(p)} size="small" variant="outlined" />)
                  )}
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  {role.userCount} user{role.userCount === 1 ? '' : 's'}
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}

      {data && !isMobile && (
        <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
          <Table aria-label="Roles and page access">
            <TableHead>
              <TableRow>
                <TableCell component="th" scope="col">
                  Role
                </TableCell>
                {pageOptions.map((p) => (
                  <TableCell key={p.key} component="th" scope="col" align="center">
                    {p.label}
                  </TableCell>
                ))}
                <TableCell component="th" scope="col" align="right">
                  Users
                </TableCell>
                <TableCell component="th" scope="col" align="right">
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {roles.map((role) => (
                <TableRow key={role.id} hover>
                  <TableCell component="th" scope="row">
                    <RoleName role={role} />
                  </TableCell>
                  {pageOptions.map((p) => {
                    const granted = role.isSystem || role.pages.includes(p.key);
                    return (
                      <TableCell key={p.key} align="center">
                        {granted ? (
                          <CheckIcon color="success" fontSize="small" aria-label={`Can open ${p.label}`} />
                        ) : (
                          <Typography component="span" color="text.disabled" aria-label={`Cannot open ${p.label}`}>
                            —
                          </Typography>
                        )}
                      </TableCell>
                    );
                  })}
                  <TableCell align="right">{role.userCount}</TableCell>
                  <TableCell align="right">{actions(role)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {data && (
        <RoleFormDialog open={addOpen} onClose={() => setAddOpen(false)} pageOptions={pageOptions} />
      )}
      {editingRole && (
        <RoleFormDialog
          open
          onClose={() => setEditingRole(null)}
          pageOptions={pageOptions}
          role={editingRole}
        />
      )}

      <Dialog
        open={Boolean(deletingRole)}
        onClose={deleteMutation.isPending ? undefined : () => setDeletingRole(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Delete role</DialogTitle>
        <DialogContent>
          <DialogContentText>Delete the role "{deletingRole?.name}"? This can't be undone.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeletingRole(null)} disabled={deleteMutation.isPending}>
            Cancel
          </Button>
          <Button onClick={confirmDelete} color="error" variant="contained" disabled={deleteMutation.isPending}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
