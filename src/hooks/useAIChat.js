import { useState } from 'react';
import useAIChatStore from '../store/useAIChatStore';
import useDebuggerStore from '../store/useDebuggerStore';
import api from '../utils/api';

export const useAIChat = () => {
  const { addMessage, updateLastMessage, setStreaming, activeConversationId } = useAIChatStore();
  const [error, setError] = useState(null);

  const sendMessage = async (text) => {
    setError(null);
    addMessage({ id: Date.now().toString(), role: 'user', content: text });
    setStreaming(true);

    try {
      const { data } = await api.post(
        '/ai-chat/conversations/message',
        {
          message: text,
          conversationId: activeConversationId
        },
        { timeout: 90000 }
      );
      
      // Update store with new conversationId if this is the first message
      if (!activeConversationId && data.conversationId) {
        useAIChatStore.getState().setActiveConversation(data.conversationId);
      }

      // --- TRACE CONSOLE INTEGRATION ---
      const debugData = data.debug || (data.aiResult && data.aiResult.debug);
      if (debugData && debugData.traceId) {
        if (useDebuggerStore.getState().isOpen) {
          api.get(`/admin/ai/trace/${debugData.traceId}`).then((res) => {
            if (res.data && res.data.trace) {
              useDebuggerStore.getState().setActiveTrace(res.data.trace);
            }
          }).catch(console.error);
        }
      }
      // ---------------------------------

      const aiResult = data.aiResult;
      
      // Strict JSON Action Dispatch: Append as a widget message
      if (aiResult && aiResult.type === 'action') {
        addMessage({ 
          id: (Date.now() + 1).toString(), 
          role: 'assistant', 
          content: '', 
          metadata: { actionTrigger: aiResult.action, isWidget: true } 
        });
        setStreaming(false);
        return;
      }

      // Standard text response
      const finalResponse =
        data?.assistantMessage?.content ||
        aiResult?.response ||
        "I'm sorry, I couldn't generate a response right now. Please try again.";
      
      addMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: '' });
      
      const chunks = finalResponse.split(' ');
      for (let i = 0; i < chunks.length; i += 3) {
        await new Promise((r) => setTimeout(r, 15));
        const slice = chunks.slice(i, i + 3).join(' ');
        updateLastMessage(slice + (i + 3 < chunks.length ? ' ' : ''));
      }
    } catch (err) {
      setError(err.message);
      addMessage({
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `⚠️ Request timed out or failed (${err.response?.data?.error || err.message}). Please try again.`
      });
    } finally {
      setStreaming(false);
    }
  };

  return { sendMessage, error };
};