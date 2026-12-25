import { useEffect, useState } from 'react';
import { useHelpdesk } from '../context/HelpdeskContext';
import ChatWidget from '../components/ChatWidget';

export default function WidgetEmbed() {
  const { isAgentOnline } = useHelpdesk();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    // Notify parent window when the widget opens or closes so it can resize the iframe
    window.parent.postMessage(isOpen ? 'weverify-widget-open' : 'weverify-widget-close', '*');
  }, [isOpen]);

  return (
    <div className="w-full h-full bg-transparent overflow-hidden flex flex-col items-end justify-end">
       <ChatWidget 
          isAgentOnline={isAgentOnline} 
          isWidgetMode={true}
          isOpen={isOpen}
          setIsOpen={setIsOpen}
        />
    </div>
  );
}
