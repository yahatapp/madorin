import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98] cursor-pointer",
  {
    variants: {
      variant: {
        filled:
          "bg-primary text-primary-foreground shadow-sm hover:brightness-105",
        tonal:
          "bg-secondary-container text-on-secondary-container hover:brightness-95",
        outlined:
          "border border-outline text-primary bg-transparent hover:bg-primary/8",
        text: "text-primary hover:bg-primary/8",
      },
      size: {
        default: "min-h-11 min-w-11 px-5 py-2.5",
        sm: "min-h-11 min-w-11 px-3.5 py-2 text-xs",
        icon: "min-h-11 min-w-11 h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "filled",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
