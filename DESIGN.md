# PAI (Paytm AI) design

The dashboard uses white cards on snow (#f9f9f9) in light mode and charcoal panels in dark mode. Keep borders, supporting text and secondary controls neutral. Pink (#ff6392) marks primary actions, the PAI pulse and checked controls. Use soft pink with contrasting rose text for active navigation, selected periods and onboarding milestones. Reserve blue (#5aa9e6) and sky (#7fc8f8) for data and links, with a deeper blue for links on light backgrounds. Yellow (#ffe45e) highlights text selections. Errors use red.

Use Segoe UI with a system sans fallback, sentence case, and tabular numerals for metrics. Use Phosphor duotone icons for navigation and objects, bold weight for small actions, and visible focus indicators. Keep borders fine, controls consistent, and accent colors reserved for actions and meaning.

Desktop uses the shadcn Sidebar and a top bar for workspace, notifications and account controls. On mobile, the sidebar opens as a sheet and workspace controls remain reachable. Shared shadcn components use the palette through semantic Tailwind tokens. React Bits Count Up animates changes to overview totals while preserving the exact value for assistive technology. The overview pairs daily intake with cumulative onboarding progress above recent leads. The workspace container determines when panels stack, accounting for the open sidebar.

Use the control border and focus ring tokens for functional boundaries and the regular border token for dividers. Keep mobile controls at 44 CSS pixels, and keep secondary table columns in record detail when the table container is narrow. Set the title, section, label, and tabular value scale through the shared CSS tokens. The pipeline adapts to container width, including when the sidebar is expanded.
