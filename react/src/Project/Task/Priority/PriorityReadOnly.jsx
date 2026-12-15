import React from 'react';
import { PrioritySlider } from './Priority';

export default function PriorityReadOnly({ activePriority }) {
  return <PrioritySlider activePriority={activePriority} disabled />;
}
