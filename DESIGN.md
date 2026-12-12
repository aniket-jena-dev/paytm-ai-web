# PAI (Paytm AI) design

The dashboard serves operators who need to read state and act quickly. Blue (#5aa9e6) marks primary actions. Sky blue (#7fc8f8) highlights active navigation and tints secondary surfaces. Snow (#f9f9f9) forms the light canvas, yellow (#ffe45e) identifies pipeline steps and selected text, and pink (#ff6392) marks the PAI pulse. Use navy ink on bright fills and deeper shades for links and focus rings on light surfaces. Dark mode uses navy panels and sky blue links.

Use Segoe UI with a system sans fallback, sentence case, and tabular numerals for metrics. Use Phosphor duotone icons for navigation and objects, bold weight for small actions, and visible focus indicators. Keep borders fine, controls consistent, and accent colors reserved for actions and meaning.

Desktop uses the shadcn Sidebar and a top bar for workspace and account controls. On mobile, the sidebar opens as a sheet and workspace controls remain reachable. Shared shadcn components use the palette through semantic Tailwind tokens. React Bits Count Up animates changes to overview totals while preserving the exact value for assistive technology. The overview leads with a horizontal sequence of onboarding milestones. Operators can see the progression at a glance and cross-check the counts against the date range.

Use the control border and selected marker tokens for functional boundaries and the regular border token for dividers. Keep mobile controls at 44 CSS pixels, and keep secondary table columns in record detail when the table container is narrow. Set the title, section, label, and tabular value scale through the shared CSS tokens. The pipeline adapts to container width, including when the sidebar is expanded.
