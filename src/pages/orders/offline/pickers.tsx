import { useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { CustomerSummary } from '../../../api/types';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { useB2bCustomerSearch, useProductSearch, useStaffDirectory } from './hooks';
import { PickedProduct, productOption, StaffOption } from './formState';

/** Typed like a phone number -> digits only, so "+91 98220-11223" matches. */
function searchTerm(input: string): string {
  return /^[\d\s+\-()]+$/.test(input.trim()) ? input.replace(/\D/g, '') : input.trim();
}

interface CustomerPickerProps {
  value: CustomerSummary | null;
  onChange: (value: CustomerSummary | null) => void;
  onBlur: () => void;
  error: string | null;
}

/** Customer: Active B2B accounts only, searched by name or mobile. */
export function CustomerPicker({ value, onChange, onBlur, error }: CustomerPickerProps) {
  const [input, setInput] = useState('');
  const term = useDebouncedValue(searchTerm(input));
  const { data, isFetching, isError, refetch } = useB2bCustomerSearch(term);
  const options = data ?? [];
  const tooShort = term.length < 2;

  return (
    <Autocomplete
      id="offline-customer"
      value={value}
      onChange={(_, next) => onChange(next)}
      inputValue={input}
      onInputChange={(_, next) => setInput(next)}
      options={value && !options.some((o) => o.cognitoSub === value.cognitoSub) ? [value, ...options] : options}
      filterOptions={(o) => o}
      getOptionLabel={(o) => o.name}
      isOptionEqualToValue={(a, b) => a.cognitoSub === b.cognitoSub}
      loading={isFetching}
      noOptionsText={
        tooShort
          ? 'Type at least 2 characters of a name or mobile'
          : isError
            ? "Couldn't load customers"
            : 'No active B2B customer matches'
      }
      renderOption={({ key, ...props }, option) => (
        <Box component="li" key={key} {...props}>
          <Box>
            <Typography>{option.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {option.mobile}
            </Typography>
          </Box>
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Customer"
          required
          onBlur={onBlur}
          error={Boolean(error) || isError}
          helperText={
            error ??
            (isError ? (
              <span>
                Couldn&apos;t load customers.{' '}
                <a
                  href="#retry"
                  onClick={(e) => {
                    e.preventDefault();
                    void refetch();
                  }}
                >
                  Retry
                </a>
              </span>
            ) : (
              'Active B2B customers only. Search by name or mobile.'
            ))
          }
        />
      )}
      sx={{ minWidth: 300, flex: 2 }}
    />
  );
}

interface SoldByPickerProps {
  value: StaffOption | null;
  onChange: (value: StaffOption | null) => void;
  onBlur: () => void;
  error: string | null;
  /** The signed-in admin, offered even if the list can't load. */
  self: StaffOption | null;
}

/** Sold by: any active portal user (D5). */
export function SoldByPicker({ value, onChange, onBlur, error, self }: SoldByPickerProps) {
  const { data, isError, isLoading } = useStaffDirectory();
  const listed = data?.items ?? [];
  const options =
    isError && self ? [self] : value && !listed.some((s) => s.id === value.id) ? [value, ...listed] : listed;
  const helper = error
    ? error
    : isError
      ? "Couldn't load the staff list; only you can be chosen right now."
      : data?.truncated
        ? 'Showing the first 500 staff. Type to search.'
        : null;

  return (
    <Autocomplete
      id="offline-sold-by"
      value={value}
      onChange={(_, next) => onChange(next)}
      options={options}
      loading={isLoading}
      getOptionLabel={(o) => o.name}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      renderInput={(params) => (
        <TextField {...params} label="Sold by" required onBlur={onBlur} error={Boolean(error)} helperText={helper} />
      )}
      sx={{ minWidth: 220, flex: 1 }}
    />
  );
}

interface ProductPickerProps {
  id: string;
  value: PickedProduct | null;
  onChange: (value: PickedProduct | null) => void;
  onBlur: () => void;
  error: string | null;
  /** Products already on other lines: shown but disabled. */
  usedIds: Set<string>;
}

/** A line's product: active catalog products, searched by name. */
export function ProductPicker({ id, value, onChange, onBlur, error, usedIds }: ProductPickerProps) {
  const [input, setInput] = useState('');
  const term = useDebouncedValue(input.trim());
  const { data, isFetching, isError, refetch } = useProductSearch(term);
  const options = (data ?? []).map(productOption);

  return (
    <Autocomplete
      id={id}
      value={value}
      onChange={(_, next) => onChange(next)}
      inputValue={input}
      onInputChange={(_, next) => setInput(next)}
      options={value && !options.some((o) => o.id === value.id) ? [value, ...options] : options}
      filterOptions={(o) => o}
      getOptionLabel={(o) => o.label}
      getOptionDisabled={(o) => usedIds.has(o.id) && o.id !== value?.id}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      loading={isFetching}
      noOptionsText={term ? (isError ? "Couldn't load products" : 'No active product matches') : 'Type a product name'}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Product"
          size="small"
          required
          onBlur={onBlur}
          error={Boolean(error) || isError}
          helperText={
            error ??
            (isError ? (
              <a
                href="#retry"
                onClick={(e) => {
                  e.preventDefault();
                  void refetch();
                }}
              >
                Retry loading products
              </a>
            ) : null)
          }
        />
      )}
      sx={{ minWidth: 240 }}
    />
  );
}
