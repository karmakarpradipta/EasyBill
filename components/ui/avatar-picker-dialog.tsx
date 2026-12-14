"use client";

import "react-easy-crop/react-easy-crop.css";

import { useEffect, useState } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import {
  Alert,
  Box,
  Button,
  Dialog,
  HStack,
  IconButton,
  Portal,
  Slider,
  Stack,
  Text,
} from "@chakra-ui/react";
import {
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  X,
} from "lucide-react";
import { renderAdjustedAvatarFile } from "@/lib/crop-image";
import { useLanguage } from "@/components/language-provider";
import { Tooltip } from "@/components/ui/tooltip";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface AdjustState {
  crop: Point;
  zoom: number;
  baseRotation: number;
  tilt: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  croppedAreaPixels: Area | null;
}

function createInitialAdjustState(): AdjustState {
  return {
    crop: { x: 0, y: 0 },
    zoom: 1,
    baseRotation: 0,
    tilt: 0,
    flipHorizontal: false,
    flipVertical: false,
    croppedAreaPixels: null,
  };
}

function AvatarAdjustDialogBody({
  imageSrc,
  onSaveCroppedFile,
  onClose,
  onBusyChange,
}: {
  imageSrc: string;
  onSaveCroppedFile: (file: File) => Promise<void>;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { t } = useLanguage();
  const [adjustState, setAdjustState] = useState<AdjustState>(
    createInitialAdjustState,
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    onBusyChange(isSaving);
    return () => onBusyChange(false);
  }, [isSaving, onBusyChange]);

  async function handleSaveAdjustedPhoto() {
    if (!adjustState.croppedAreaPixels || isSaving) return;
    setError(null);
    setIsSaving(true);
    try {
      const totalRotation = adjustState.baseRotation + adjustState.tilt;
      const croppedFile = await renderAdjustedAvatarFile({
        imageSrc,
        croppedAreaPixels: adjustState.croppedAreaPixels,
        rotation: totalRotation,
        flipHorizontal: adjustState.flipHorizontal,
        flipVertical: adjustState.flipVertical,
      });

      if (croppedFile.size > MAX_UPLOAD_BYTES) {
        throw new Error(t.profile.avatarCroppedTooLarge);
      }

      await onSaveCroppedFile(croppedFile);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t.profile.photoUploadFailedDefault,
      );
    } finally {
      setIsSaving(false);
    }
  }

  const totalRotation = adjustState.baseRotation + adjustState.tilt;

  return (
    <>
      <Dialog.Header
        px="6"
        py="4"
        borderBottomWidth="1px"
        alignItems="center"
        justifyContent="space-between"
      >
        <Dialog.Title textStyle="xl">{t.profile.adjustPhotoTitle}</Dialog.Title>
        <Tooltip content={t.common.close}>
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t.common.close}
            disabled={isSaving}
            onClick={onClose}
          >
            <X size={18} />
          </IconButton>
        </Tooltip>
      </Dialog.Header>

      <Dialog.Body px="6" py="5">
        <Stack gap="4">
          <Box
            position="relative"
            w="full"
            h={{ base: "64", sm: "80" }}
            bg="gray.950"
            rounded="xl"
            overflow="hidden"
            borderWidth="1px"
            borderColor="border"
          >
            <Cropper
              image={imageSrc}
              crop={adjustState.crop}
              zoom={adjustState.zoom}
              rotation={totalRotation}
              aspect={1}
              minZoom={1}
              maxZoom={3}
              cropShape="round"
              showGrid={false}
              transform={[
                `translate(${adjustState.crop.x}px, ${adjustState.crop.y}px)`,
                `rotateZ(${totalRotation}deg)`,
                `scale(${adjustState.zoom * (adjustState.flipHorizontal ? -1 : 1)}, ${adjustState.zoom * (adjustState.flipVertical ? -1 : 1)})`,
              ].join(" ")}
              onCropChange={(crop) =>
                setAdjustState((prev) => ({ ...prev, crop }))
              }
              onZoomChange={(zoom) =>
                setAdjustState((prev) => ({ ...prev, zoom }))
              }
              onCropComplete={(_croppedArea, croppedAreaPixels) =>
                setAdjustState((prev) => ({ ...prev, croppedAreaPixels }))
              }
            />
          </Box>

          <Text textStyle="xs" color="fg.muted" textAlign="center">
            {t.profile.adjustPhotoHint}
          </Text>

          <Stack gap="3">
            <Slider.Root
              min={1}
              max={3}
              step={0.05}
              value={[adjustState.zoom]}
              disabled={isSaving}
              onValueChange={(details) =>
                setAdjustState((prev) => ({
                  ...prev,
                  zoom: details.value[0] ?? prev.zoom,
                }))
              }
            >
              <HStack justify="space-between" mb="1">
                <Slider.Label textStyle="sm">{t.profile.zoomLabel}</Slider.Label>
                <Text textStyle="xs" color="fg.muted" fontWeight="medium">
                  {adjustState.zoom.toFixed(1)}×
                </Text>
              </HStack>
              <Slider.Control>
                <Slider.Track>
                  <Slider.Range />
                </Slider.Track>
                <Slider.Thumb index={0} />
              </Slider.Control>
            </Slider.Root>

            <Slider.Root
              min={-45}
              max={45}
              step={1}
              value={[adjustState.tilt]}
              disabled={isSaving}
              onValueChange={(details) =>
                setAdjustState((prev) => ({
                  ...prev,
                  tilt: details.value[0] ?? prev.tilt,
                }))
              }
            >
              <HStack justify="space-between" mb="1">
                <Slider.Label textStyle="sm">{t.profile.tiltLabel}</Slider.Label>
                <Text textStyle="xs" color="fg.muted" fontWeight="medium">
                  {adjustState.tilt > 0
                    ? `+${adjustState.tilt}°`
                    : `${adjustState.tilt}°`}
                </Text>
              </HStack>
              <Slider.Control>
                <Slider.Track>
                  <Slider.Range />
                </Slider.Track>
                <Slider.Thumb index={0} />
              </Slider.Control>
            </Slider.Root>
          </Stack>

          <HStack gap="2" wrap="wrap" justify="center">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() =>
                setAdjustState((prev) => ({
                  ...prev,
                  baseRotation: (prev.baseRotation + 90) % 360,
                }))
              }
            >
              <RotateCw size={15} />
              {t.profile.rotateButton}
            </Button>

            <Button
              type="button"
              size="sm"
              variant={adjustState.flipHorizontal ? "solid" : "outline"}
              disabled={isSaving}
              onClick={() =>
                setAdjustState((prev) => ({
                  ...prev,
                  flipHorizontal: !prev.flipHorizontal,
                }))
              }
            >
              <FlipHorizontal2 size={15} />
              {t.profile.flipHorizontalButton}
            </Button>

            <Button
              type="button"
              size="sm"
              variant={adjustState.flipVertical ? "solid" : "outline"}
              disabled={isSaving}
              onClick={() =>
                setAdjustState((prev) => ({
                  ...prev,
                  flipVertical: !prev.flipVertical,
                }))
              }
            >
              <FlipVertical2 size={15} />
              {t.profile.flipVerticalButton}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSaving}
              onClick={() => setAdjustState(createInitialAdjustState())}
            >
              <RotateCcw size={15} />
              {t.profile.resetAdjustmentsButton}
            </Button>
          </HStack>

          {error && (
            <Alert.Root status="error" size="md">
              <Alert.Indicator />
              <Alert.Title textStyle="sm">{error}</Alert.Title>
            </Alert.Root>
          )}
        </Stack>
      </Dialog.Body>

      <Dialog.Footer
        px="6"
        py="4"
        borderTopWidth="1px"
        justifyContent="flex-end"
        gap="3"
      >
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={isSaving}
          onClick={onClose}
        >
          {t.common.cancel}
        </Button>
        <Button
          type="button"
          size="lg"
          loading={isSaving}
          disabled={!adjustState.croppedAreaPixels}
          onClick={() => void handleSaveAdjustedPhoto()}
        >
          {t.profile.savePhotoButton}
        </Button>
      </Dialog.Footer>
    </>
  );
}

/**
 * Interactive crop, zoom, rotation, tilt, and H/V flip modal opened after a
 * user chooses a custom image file on `/dashboard/profile`.
 */
export function AvatarAdjustDialog({
  imageSrc,
  onClose,
  onSaveCroppedFile,
}: {
  imageSrc: string | null;
  onClose: () => void;
  onSaveCroppedFile: (file: File) => Promise<void>;
}) {
  const [isBusy, setIsBusy] = useState(false);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && !isBusy) {
      onClose();
    }
  }

  return (
    <Dialog.Root
      open={Boolean(imageSrc)}
      onOpenChange={(details) => handleOpenChange(details.open)}
      placement="center"
      scrollBehavior="inside"
      size="lg"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner p="4">
          <Dialog.Content
            rounded="xl"
            bg={{ _light: "white", _dark: "gray.900" }}
            borderWidth="1px"
            borderColor="border"
          >
            {imageSrc && (
              <AvatarAdjustDialogBody
                key={imageSrc}
                imageSrc={imageSrc}
                onSaveCroppedFile={onSaveCroppedFile}
                onClose={onClose}
                onBusyChange={setIsBusy}
              />
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
