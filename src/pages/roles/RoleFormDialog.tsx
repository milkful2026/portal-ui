import { FormEvent, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import FormGroup from '@mui/material/FormGroup';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Checkbox from '@mui/material/Checkbox';
import { useSnackbar } from 'notistack';
import { AdminErrorCode, AdminRoleDefinition, ApiError, PageKey, PageOption } from '../../api/types';
import { useCreateRoleMutation, useUpdateRoleMutation } from './hooks';

// Mirrors identity-auth's own rule (role_service.py): commas are excluded
// because role names travel comma-joined between services.
const ROLE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]{1,49}$/;

function validateRoleName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) return 'Enter a role name.';
  if (!ROLE_NAME_PATTERN.test(name)) {
    return "Use 2-50 letters, numbers, spaces, '-' or '_', starting with a letter or number.";
  }
  return null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  pageOptions: PageOption[];
  role?: AdminRoleDefinition; // present => edit mode
}

export default function RoleFormDialog({ open, onClose, pageOptions, role }: Props) {
  const isEdit = Boolean(role);
  const { enqueueSnackbar } = useSnackbar();
  const createMutation = useCreateRoleMutation();
  const updateMutation = useUpdateRoleMutation();
  const submitting = createMutation.isPending || updateMutation.isPending;

  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [pages, setPages] = useState<PageKey[]>(role?.pages ?? []);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  function close() {
    setName('');
    setDescription('');
    setPages([]);
    setNameError(null);
    setFormError(null);
    onClose();
  }

  function togglePage(key: PageKey, checked: boolean) {
    setPages((prev) => (checked ? [...prev, key] : prev.filter((p) => p !== key)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const nameValidation = validateRoleName(name);
    setNameError(nameValidation);
    if (nameValidation) return;

    // Keep display order regardless of click order.
    const orderedPages = pageOptions.map((p) => p.key).filter((k) => pages.includes(k));
    const payload = {
      name: name.trim().replace(/\s+/g, ' '),
      description: description.trim() || null,
      pages: orderedPages,
    };

    try {
      if (isEdit) {
        await updateMutation.mutateAsync({ id: role!.id, payload });
        enqueueSnackbar(`Role "${payload.name}" updated.`, { variant: 'success' });
      } else {
        await createMutation.mutateAsync(payload);
        enqueueSnackbar(`Role "${payload.name}" created.`, { variant: 'success' });
      }
      close();
    } catch (err) {
      if (err instanceof ApiError && err.code === AdminErrorCode.ROLE_NAME_EXISTS) {
        setNameError(err.message);
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
      }
    }
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : close} fullWidth maxWidth="sm">
      <DialogTitle>{isEdit ? `Edit role: ${role!.name}` : 'Add Role'}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogContent>
          <Stack spacing={2}>
            {formError && <Alert severity="error">{formError}</Alert>}
            <TextField
              label="Role name"
              fullWidth
              required
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(null);
              }}
              error={Boolean(nameError)}
              helperText={nameError ?? ' '}
            />
            <TextField
              label="Description"
              fullWidth
              multiline
              minRows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 255 } }}
            />
            <FormControl component="fieldset">
              <FormLabel component="legend">Pages this role can open</FormLabel>
              <FormGroup>
                {pageOptions.map((option) => (
                  <FormControlLabel
                    key={option.key}
                    control={
                      <Checkbox
                        checked={pages.includes(option.key)}
                        onChange={(e) => togglePage(option.key, e.target.checked)}
                      />
                    }
                    label={option.label}
                  />
                ))}
              </FormGroup>
              <FormHelperText>
                Every role can open the Dashboard. Users and Roles &amp; Access are SuperAdmin-only.
                {isEdit && role!.userCount > 0
                  ? ` Changes apply to this role's ${role!.userCount} user${role!.userCount === 1 ? '' : 's'} right away.`
                  : ''}
              </FormHelperText>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {isEdit ? 'Save' : 'Create'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
