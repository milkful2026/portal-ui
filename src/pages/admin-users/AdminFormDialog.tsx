import { FormEvent, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import Checkbox from '@mui/material/Checkbox';
import ListItemText from '@mui/material/ListItemText';
import { useSnackbar } from 'notistack';
import { AdminErrorCode, AdminRole, AdminUser, ApiError } from '../../api/types';
import { validateCidrField, parseCidrList } from '../../utils/cidr';
import { validateMaxSessionsField, parseMaxSessions } from '../../utils/maxSessions';
import { requiresRoleChangeConfirmation, roleChangeConfirmationMessage } from '../../utils/roleChange';
import { logAdminAnalyticsEvent } from '../../utils/analytics';
import { useCreateAdminMutation, useUpdateAdminMutation } from './hooks';
import { useRolesQuery } from '../roles/hooks';
import RoleChangeConfirmDialog from './RoleChangeConfirmDialog';

interface Props {
  open: boolean;
  onClose: () => void;
  admin?: AdminUser; // present => edit mode
}

export default function AdminFormDialog({ open, onClose, admin }: Props) {
  const isEdit = Boolean(admin);
  const { enqueueSnackbar } = useSnackbar();
  const createMutation = useCreateAdminMutation();
  const updateMutation = useUpdateAdminMutation();

  const [name, setName] = useState(admin?.name ?? '');
  const [email, setEmail] = useState(admin?.email ?? '');
  const [roles, setRoles] = useState<AdminRole[]>(admin?.roles ?? []);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const {
    data: rolesData,
    isLoading: rolesLoading,
    isError: rolesFailed,
    refetch: refetchRoles,
  } = useRolesQuery();
  // Without the role list nobody can pick a role, so saving is blocked.
  const rolesUnavailable = rolesLoading || rolesFailed;
  const roleDefinitions = rolesData?.items ?? [];
  const [ipAllowlist, setIpAllowlist] = useState((admin?.ipAllowlist ?? []).join(', '));
  const [maxSessions, setMaxSessions] = useState(
    admin?.maxConcurrentSessions != null ? String(admin.maxConcurrentSessions) : '',
  );

  const [emailError, setEmailError] = useState<string | null>(null);
  const [cidrError, setCidrError] = useState<string | null>(null);
  const [maxSessionsError, setMaxSessionsError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState(false);

  const submitting = createMutation.isPending || updateMutation.isPending;

  function resetAndClose() {
    setName('');
    setEmail('');
    setRoles([]);
    setRolesError(null);
    setIpAllowlist('');
    setMaxSessions('');
    setEmailError(null);
    setCidrError(null);
    setMaxSessionsError(null);
    setFormError(null);
    onClose();
  }

  async function performUpdate() {
    const { valid } = parseCidrList(ipAllowlist);
    try {
      const updated = await updateMutation.mutateAsync({
        id: admin!.id,
        payload: {
          roles,
          ipAllowlist: valid,
          maxConcurrentSessions: parseMaxSessions(maxSessions),
        },
      });
      logAdminAnalyticsEvent(
        requiresRoleChangeConfirmation(admin!.roles, roles) ? 'admin_user.role_changed' : 'admin_user.session_ip_updated',
        updated.id,
      );
      enqueueSnackbar('Admin account updated.', { variant: 'success' });
      resetAndClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
      } else {
        setFormError('Something went wrong. Try again.');
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setEmailError(null);

    const rolesValidation = roles.length === 0 ? 'Select at least one role.' : null;
    setRolesError(rolesValidation);
    const cidrValidation = validateCidrField(ipAllowlist);
    setCidrError(cidrValidation);
    const maxSessionsValidation = isEdit ? validateMaxSessionsField(maxSessions) : null;
    setMaxSessionsError(maxSessionsValidation);
    if (rolesValidation || cidrValidation || maxSessionsValidation) return;

    if (isEdit) {
      if (requiresRoleChangeConfirmation(admin!.roles, roles)) {
        setPendingRoleChange(true);
        return;
      }
      await performUpdate();
      return;
    }

    try {
      const created = await createMutation.mutateAsync({ name, email, roles });
      logAdminAnalyticsEvent('admin_user.created', created.id);
      enqueueSnackbar(`Admin account created. An invitation has been sent to ${created.email}.`, {
        variant: 'success',
      });
      resetAndClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === AdminErrorCode.ADMIN_EMAIL_EXISTS) {
          setEmailError(err.message);
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Something went wrong. Try again.');
      }
    }
  }

  return (
    <>
      <Dialog open={open} onClose={submitting ? undefined : resetAndClose} fullWidth maxWidth="sm">
        <DialogTitle>{isEdit ? 'Edit Roles' : 'Add User'}</DialogTitle>
        <Box component="form" onSubmit={handleSubmit} noValidate>
          <DialogContent>
            <Stack spacing={2}>
              {formError && <Alert severity="error">{formError}</Alert>}
              {rolesFailed && (
                <Alert
                  severity="error"
                  action={
                    <Button color="inherit" size="small" onClick={() => refetchRoles()}>
                      Retry
                    </Button>
                  }
                >
                  Couldn't load the list of roles, so roles can't be chosen right now.
                </Alert>
              )}
              <TextField
                label="Name"
                fullWidth
                required
                autoFocus={!isEdit}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isEdit}
              />
              <TextField
                label="Email"
                type="email"
                fullWidth
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isEdit}
                error={Boolean(emailError)}
                helperText={emailError ?? ' '}
              />
              <TextField
                select
                label="Roles"
                fullWidth
                required
                autoFocus={isEdit}
                value={roles}
                disabled={rolesUnavailable}
                error={Boolean(rolesError)}
                helperText={
                  rolesError ??
                  "A user can open every page any of their roles allows. Manage roles on the Roles & Access page."
                }
                onChange={(e) => {
                  const value = e.target.value as unknown as AdminRole[] | string;
                  setRoles(typeof value === 'string' ? value.split(',') : value);
                  setRolesError(null);
                }}
                slotProps={{
                  select: {
                    multiple: true,
                    renderValue: (selected) => (
                      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                        {(selected as AdminRole[]).map((r) => (
                          <Chip key={r} label={r} size="small" />
                        ))}
                      </Stack>
                    ),
                  },
                }}
              >
                {roleDefinitions.map((r) => (
                  <MenuItem key={r.id} value={r.name}>
                    <Checkbox checked={roles.includes(r.name)} size="small" />
                    <ListItemText
                      primary={r.name}
                      secondary={r.isSystem ? 'Full access, including users and roles' : r.description}
                    />
                  </MenuItem>
                ))}
              </TextField>

              {isEdit && (
                <>
                  <TextField
                    label="IP Allowlist"
                    placeholder="e.g. 10.0.0.0/8, 192.168.1.0/24"
                    helperText={cidrError ?? 'Comma-separated CIDR ranges. Leave empty for no IP restriction.'}
                    fullWidth
                    error={Boolean(cidrError)}
                    value={ipAllowlist}
                    onChange={(e) => {
                      setIpAllowlist(e.target.value);
                      setCidrError(null);
                    }}
                    onBlur={(e) => setCidrError(validateCidrField(e.target.value))}
                  />
                  <TextField
                    label="Max Concurrent Sessions"
                    type="number"
                    fullWidth
                    placeholder="Unlimited"
                    helperText={maxSessionsError ?? '0 means no sessions allowed. Leave empty for unlimited.'}
                    error={Boolean(maxSessionsError)}
                    value={maxSessions}
                    onChange={(e) => {
                      setMaxSessions(e.target.value);
                      setMaxSessionsError(null);
                    }}
                    onBlur={(e) => setMaxSessionsError(validateMaxSessionsField(e.target.value))}
                    slotProps={{ htmlInput: { min: 0 } }}
                  />
                </>
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={resetAndClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={submitting || rolesUnavailable}>
              {isEdit ? 'Save' : 'Create'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {isEdit && (
        <RoleChangeConfirmDialog
          open={pendingRoleChange}
          message={roleChangeConfirmationMessage(admin!.name, admin!.roles, roles)}
          submitting={submitting}
          onCancel={() => setPendingRoleChange(false)}
          onConfirm={async () => {
            await performUpdate();
            setPendingRoleChange(false);
          }}
        />
      )}
    </>
  );
}

