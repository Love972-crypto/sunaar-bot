import { createContext, ReactNode, useContext, useMemo, useState } from 'react';

type DraftRequest = {
  id: number;
  value: string;
};

type ChatDockContextValue = {
  open: boolean;
  draftRequest: DraftRequest;
  openChat: (draft?: string) => void;
  closeChat: () => void;
};

const ChatDockContext = createContext<ChatDockContextValue | null>(null);

export function ChatDockProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [draftRequest, setDraftRequest] = useState<DraftRequest>({ id: 0, value: '' });

  const value = useMemo<ChatDockContextValue>(
    () => ({
      open,
      draftRequest,
      openChat: (draft = '') => {
        setOpen(true);
        if (draft) setDraftRequest((current) => ({ id: current.id + 1, value: draft }));
      },
      closeChat: () => setOpen(false)
    }),
    [draftRequest, open]
  );

  return <ChatDockContext.Provider value={value}>{children}</ChatDockContext.Provider>;
}

export function useChatDock() {
  const value = useContext(ChatDockContext);
  if (!value) throw new Error('useChatDock must be used inside ChatDockProvider');
  return value;
}

