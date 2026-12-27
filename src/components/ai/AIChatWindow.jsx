import React from 'react';
import AIChatHeader from './AIChatHeader';
import AIChatSidebar from './AIChatSidebar';
import ChatInputArea from './ChatInputArea';
import MessageList from './MessageList';
import WelcomeScreen from './WelcomeScreen';
import ActionWizards from './widgets/ActionWizards';
import { X } from 'lucide-react';
import useAIChatStore from '../../store/useAIChatStore';

const AIChatWindow = () => {
  const { isSidebarOpen, messages } = useAIChatStore();

  return (
    <div className="flex flex-col h-full bg-gray-50 dark:bg-[#0a0a0a] relative transition-colors duration-300">
      <AIChatHeader />
      
      <div className="flex-1 flex overflow-hidden relative">
        <AIChatSidebar />
        
        <main className="flex-1 min-w-0 flex flex-col h-full">

          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 w-full relative">
            {messages.length === 0 ? (
              <WelcomeScreen />
            ) : (
              <MessageList />
            )}
          </div>
          <div className="p-4 bg-white dark:bg-[#111111] border-t border-gray-200 dark:border-white/10 w-full transition-colors duration-300">
            <ChatInputArea />
          </div>
        </main>
      </div>
    </div>
  );
};
export default AIChatWindow;