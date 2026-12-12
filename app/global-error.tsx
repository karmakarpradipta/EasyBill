"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1.5rem",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: "28rem",
            width: "100%",
            padding: "1.5rem",
            borderRadius: "0.75rem",
            border: "1px solid #d4d4d8",
          }}
        >
          <h2 style={{ margin: "0 0 0.5rem", fontSize: "1.125rem" }}>
            Something went wrong
          </h2>
          <p style={{ margin: "0 0 1rem", color: "#52525b", fontSize: "0.9rem" }}>
            A temporary application error occurred. Please try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              padding: "0.5rem 1rem",
              borderRadius: "0.375rem",
              border: "1px solid #18181b",
              background: "#18181b",
              color: "#ffffff",
              cursor: "pointer",
              fontSize: "0.875rem",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
