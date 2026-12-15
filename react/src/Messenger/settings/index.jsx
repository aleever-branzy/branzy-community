import React from "react";
import ChatSettingsModal from "./ChatSettingsModal.jsx";
import GroupSettingsModal from "./GroupSettingsModal.jsx";
import PrivateChatSettings from "./PrivateChatSettings.jsx";

export default function ChatSettingsRouter(props) {
  const chatType =
    props.activeChat && typeof props.activeChat.chatType === "string"
      ? props.activeChat.chatType
      : "task";

  if (chatType === "direct") {
    return <PrivateChatSettings {...props} />;
  }

  if (chatType === "group") {
    return <GroupSettingsModal {...props} />;
  }

  return <ChatSettingsModal {...props} />;
}

export { ChatSettingsModal, GroupSettingsModal, PrivateChatSettings };
