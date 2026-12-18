import React from "react";

/** Animated visual hand indicator shown on worked-example (@demo) cards. */
export const DemoPointer: React.FC<{ label?: string }> = ({ label = "Watch Watson" }) => (
  <span className="demo-pointer-chip" aria-hidden="true">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9 11.24V7.5a2.5 2.5 0 0 1 5 0v3.74c1.21-.81 2-2.18 2-3.74C16 4.74 13.76 2.5 11 2.5S6 4.74 6 7.5c0 1.56.79 2.93 2 3.74zm5.84 2.13-1.49-.68c-.21-.1-.46-.08-.65.05l-.7.47V7.5a1 1 0 0 0-2 0v9.57l-1.91-.41c-.55-.12-1.13.08-1.48.53-.38.49-.35 1.18.08 1.63l3.9 4.02c.38.39.9.61 1.44.61h4.97c1.05 0 1.94-.78 2.08-1.82l.58-4.29c.14-.98-.38-1.92-1.28-2.32l-.56-.25z" />
    </svg>
    <span>{label}</span>
  </span>
);
