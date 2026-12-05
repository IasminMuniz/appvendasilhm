<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Use the shared store-dates helpers for calendar dates and timestamp display: literal dates must not shift, and timestamps must use the store timezone consistently across SSR and browsers.
- Show immutable registration timestamps through RecordDates, independently of operational dates and statuses, so editing a record never replaces its registration date.
- Build the Codes page from current product records and reference lists; extract only explicitly saved model codes and never rename products or infer new model identities while consulting the catalog.
