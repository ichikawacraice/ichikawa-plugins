# Component composition

Patterns for a component that grows without turning into a pile of boolean props. Adapted from vercel-labs/agent-skills, `vercel-composition-patterns` (MIT, © Vercel), and from affaan-m/ECC (MIT).

## 1. Don't add a boolean prop to change behavior

Every `isThread`, `isEditing`, `showAttachments` doubles the possible states and becomes an `if` inside the component. When the third boolean shows up, compose.

```tsx
// bad: one component, five modes
<Composer isThread isEditing={false} showAttachments hideActions />

// good: the variant is a component, the parts are children
<ThreadComposer channelId="abc" />
<EditComposer messageId="xyz" />
```

Each variant assembles exactly the parts it needs (`Composer.Frame`, `.Input`, `.Footer`, `.Submit`) on top of the same base. **Explicit variant** (`<ThreadComposer>`, `<EditComposer>`) instead of a boolean mode.

## 2. Compound component: state lives in the Provider

A complex component becomes a set of parts that share context. The consumer decides which parts appear and in what order.

```tsx
<Tabs defaultValue="profile">
  <Tabs.List>
    <Tabs.Trigger value="profile">Profile</Tabs.Trigger>
    <Tabs.Trigger value="settings">Settings</Tabs.Trigger>
  </Tabs.List>
  <Tabs.Panel value="profile"><Profile /></Tabs.Panel>
</Tabs>
```

- The parent (Provider) is the only one that knows **how** state is stored (`useState`, store, server). The parts only read the context.
- Keyboard, ARIA and focus live in the "unstyled" (headless) layer: Radix, Base UI, React Aria. Don't rewrite them by hand.

## 3. Context contract: `state`, `actions`, `meta`

Define a generic interface; any Provider that fulfills it works with the same UI parts (local form state in one place, synced state in another).

```tsx
interface ComposerContext {
  state: { text: string; sending: boolean };
  actions: { update: (fn: (s: ComposerContext["state"]) => ComposerContext["state"]) => void; send: () => void };
  meta: { inputRef: React.RefObject<HTMLTextAreaElement | null> };
}
const ComposerCtx = createContext<ComposerContext | null>(null);

function useComposer() {
  const ctx = use(ComposerCtx); // React 19; use() can sit inside an if
  if (!ctx) throw new Error("Composer.* outside <Composer.Provider>");
  return ctx;
}
```

## 4. Lift state into the Provider when siblings need it

A "Send" button outside `Composer.Frame` that needs the text? Don't use a ref or an effect to pass data: put the Provider above both. Whatever is inside the Provider reads the state even when it sits outside the visual frame.

## 5. `children` instead of `renderX`

```tsx
// bad: the component decides what fits in each slot
<Composer renderHeader={() => <Header />} renderFooter={() => <Footer />} />

// good
<Composer.Frame>
  <Header />
  <Composer.Input />
  <Footer />
</Composer.Frame>
```

Render prop (function as a child) only when the parent needs to pass **data** to the child (an item in a virtualized list). To share logic, a hook is usually cleaner than a render prop.

## 6. Named slots

Layout with fixed regions: `<Page header={<Nav />} sidebar={<Filters />}>…</Page>`. For more than 3 regions, switch to a compound component.

## When not to compose

A component for a single screen, with no reuse in sight: simple props are enough. Composition costs files and indirection; buy it when the second variant appears, not before.

Source: adapted from vercel-labs/agent-skills (MIT) and affaan-m/ECC (MIT)
