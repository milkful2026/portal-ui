import { ChangeEvent, useEffect, useId, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import { ApiError, CatalogProduct } from '../../api/types';
import { useUploadProductImageMutation } from './hooks';
import { ACCEPTED_IMAGE_TYPES, imageFileError } from '../../utils/productImage';


interface Props {
  /** The product's saved image, if any. */
  imageUrl: string;
  /** Existing product: a chosen file uploads straight away. */
  productId?: string;
  onUploaded?: (product: CatalogProduct) => void;
  /** New product (no id yet): the chosen file is kept until the product is
   * created, then uploaded by the page. */
  pendingFile?: File | null;
  onPendingFileChange?: (file: File | null) => void;
  disabled?: boolean;
}

/** "Browse…" button with a preview, in place of an image URL box. */
export default function ProductImagePicker({
  imageUrl,
  productId,
  onUploaded,
  pendingFile,
  onPendingFileChange,
  disabled,
}: Props) {
  const inputId = useId();
  const upload = useUploadProductImageMutation();
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Preview a not-yet-uploaded file without sending it anywhere.
  useEffect(() => {
    if (!pendingFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  async function onFileChosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // choosing the same file again still fires a change
    if (!file) return;
    const problem = imageFileError(file);
    setError(problem);
    if (problem) return;

    if (!productId) {
      onPendingFileChange?.(file);
      return;
    }
    try {
      const updated = await upload.mutateAsync({ productId, file });
      onUploaded?.(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't upload the image. Try again.");
    }
  }

  const shown = previewUrl ?? (imageUrl || null);
  const busy = upload.isPending;

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" component="div" sx={{ mb: 1 }}>
        Product image
      </Typography>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Box
          sx={{
            width: 96,
            height: 96,
            flexShrink: 0,
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'grey.50',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {busy ? (
            <CircularProgress size={24} aria-label="Uploading image" />
          ) : shown ? (
            <Box component="img" src={shown} alt="Product image preview" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <ImageOutlinedIcon color="disabled" aria-hidden />
          )}
        </Box>
        <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
          <input
            id={inputId}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(',')}
            onChange={onFileChosen}
            disabled={disabled || busy}
            data-testid="product-image-input"
            style={{ display: 'none' }}
          />
          <Button component="label" htmlFor={inputId} variant="outlined" disabled={disabled || busy}>
            {shown ? 'Change image…' : 'Browse…'}
          </Button>
          {pendingFile && (
            <Typography variant="caption" color="text.secondary">
              {pendingFile.name}: uploads when you create the product
            </Typography>
          )}
          <Typography variant="caption" color={error ? 'error' : 'text.secondary'}>
            {error ?? 'JPG, PNG or WebP, up to 5 MB. Resized automatically for the app.'}
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
}
