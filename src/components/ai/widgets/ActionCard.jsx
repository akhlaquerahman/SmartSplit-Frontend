import React from 'react';
import { ArrowRight, FileText, CreditCard } from 'lucide-react';

const ActionCard = ({ title, description, actionText, actionType }) => {
  const getIcon = () => {
    switch(actionType) {
      case 'pay': return <CreditCard className="w-5 h-5 text-green-500" />;
      case 'view': return <FileText className="w-5 h-5 text-blue-500" />;
      default: return <ArrowRight className="w-5 h-5 text-gray-500" />;
    }
  };

  return (
    <div className="bg-white dark:bg-[#16181d] border border-gray-200 dark:border-white/10 rounded-xl p-4 shadow-sm my-3 flex items-center justify-between hover:border-blue-300 dark:hover:border-blue-500/50 transition-colors cursor-pointer">
      <div className="flex items-center gap-4">
        <div className="p-2 bg-gray-50 dark:bg-white/5 rounded-lg">
          {getIcon()}
        </div>
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white">{title}</h4>
          <p className="text-sm text-gray-500 dark:text-slate-400">{description}</p>
        </div>
      </div>
      <button className="px-4 py-2 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium text-sm rounded-lg hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors">
        {actionText}
      </button>
    </div>
  );
};
export default ActionCard;