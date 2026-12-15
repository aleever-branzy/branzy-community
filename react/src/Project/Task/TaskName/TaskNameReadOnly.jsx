import React from "react";

import HeroTitle from "../../../Components/HeroTitle";

export default function TaskNameReadOnly(props) {
  return <HeroTitle value={props.name} editing={false} editable={false} />;
}
