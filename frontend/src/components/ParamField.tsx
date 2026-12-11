"use client";

import { Hint } from "./Hint";

type Props = {
  label: string;
  hint: string;
  children: React.ReactNode;
};

export function ParamField({ label, hint, children }: Props) {
  return (
    <div>
      <div className="label-row">
        <span>{label}</span>
        <Hint text={hint} />
      </div>
      {children}
    </div>
  );
}
