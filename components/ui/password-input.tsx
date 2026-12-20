"use client";

import { forwardRef, useState } from "react";
import {
  IconButton,
  Input,
  InputGroup,
  type InputProps,
} from "@chakra-ui/react";
import { Eye, EyeOff } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { Tooltip } from "@/components/ui/tooltip";

/**
 * Password input built with Chakra UI's `InputGroup` and an accessible eye
 * toggle button to show or hide the entered password.
 */
export const PasswordInput = forwardRef<HTMLInputElement, InputProps>(
  function PasswordInput(props, ref) {
    const [visible, setVisible] = useState(false);
    const { t } = useLanguage();

    return (
      <InputGroup
        endElement={
          <Tooltip
            content={visible ? t.common.hidePassword : t.common.showPassword}
          >
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              me="-1"
              color="fg.muted"
              _hover={{ color: "fg", bg: "transparent" }}
              aria-pressed={visible}
              aria-label={
                visible ? t.common.hidePassword : t.common.showPassword
              }
              onClick={() => setVisible((prev) => !prev)}
            >
              {visible ? <EyeOff size={20} /> : <Eye size={20} />}
            </IconButton>
          </Tooltip>
        }
      >
        <Input ref={ref} {...props} type={visible ? "text" : "password"} />
      </InputGroup>
    );
  },
);
