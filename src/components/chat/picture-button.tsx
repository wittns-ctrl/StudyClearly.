"use client";

import { ImageIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const loadDialog = () => import("./picture-dialog");
const PictureDialog = dynamic(() => loadDialog().then((module) => module.PictureDialog), {
  ssr: false,
});

/** "Make a picture", under a saved answer. */
export function PictureButton({ messageId, onMade }: { messageId: number; onMade: () => void }) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        size="lg"
        className="text-sm"
        onPointerEnter={() => void loadDialog()}
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
      >
        <ImageIcon aria-hidden />
        Make a picture
      </Button>
      {opened && (
        <PictureDialog messageId={messageId} open={open} onOpenChange={setOpen} onMade={onMade} />
      )}
    </>
  );
}
