"use client";

import { useState } from "react";
import { useServerInsertedHTML } from "next/navigation";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";

interface InsertedEntry {
  name: string;
  isGlobal: boolean;
}

/**
 * Collects Emotion styles during SSR/streaming and flushes them via
 * `useServerInsertedHTML` so `<Global>` and component styles are not emitted
 * inline inside `<body>` during hydration.
 */
export function EmotionRegistry({ children }: { children: React.ReactNode }) {
  const [registry] = useState(() => {
    const cache = createCache({ key: "chakra" });
    cache.compat = true;
    const prevInsert = cache.insert;
    let inserted: InsertedEntry[] = [];

    cache.insert = (...args) => {
      const [selector, serialized] = args;
      if (cache.inserted[serialized.name] === undefined) {
        inserted.push({
          name: serialized.name,
          isGlobal:
            selector === "" && !serialized.name.startsWith("animation-"),
        });
      }
      return prevInsert(...args);
    };

    const flush = () => {
      const prevInserted = inserted;
      inserted = [];
      return prevInserted;
    };

    return { cache, flush };
  });

  useServerInsertedHTML(() => {
    const entries = registry.flush();
    if (entries.length === 0) {
      return null;
    }

    let styles = "";
    const names: string[] = [];
    const globals: Array<{ name: string; style: string }> = [];

    for (const { name, isGlobal } of entries) {
      const style = registry.cache.inserted[name];
      if (typeof style !== "string" || style.length === 0) {
        continue;
      }
      if (isGlobal) {
        globals.push({ name, style });
      } else {
        names.push(name);
        styles += style;
      }
    }

    return (
      <>
        {globals.map(({ name, style }) => (
          <style
            key={name}
            data-emotion={`${registry.cache.key}-global ${name}`}
            dangerouslySetInnerHTML={{ __html: style }}
          />
        ))}
        {names.length > 0 && (
          <style
            data-emotion={`${registry.cache.key} ${names.join(" ")}`}
            dangerouslySetInnerHTML={{ __html: styles }}
          />
        )}
      </>
    );
  });

  return <CacheProvider value={registry.cache}>{children}</CacheProvider>;
}
