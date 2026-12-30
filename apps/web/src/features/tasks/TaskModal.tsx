import { TASK_TITLE_MAX } from '@todo/shared';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../modal/Modal';
import { GrowingField } from './GrowingField';
import { TaskDetail, type TaskDetailProps } from './TaskDetail';

/** Task detail in a modal; the title in its header is the field that edits it. */
export function TaskModal(props: TaskDetailProps) {
  const { task, onClose } = props;
  const { t } = useTranslation();
  const formId = useId();
  const [title, setTitle] = useState(task.title);
  return (
    <Modal
      label={task.title}
      onClose={onClose}
      header={
        <GrowingField
          form={formId}
          className="task-modal__title"
          aria-label={t('tasks.title')}
          required
          value={title}
          maxLength={TASK_TITLE_MAX}
          onChange={setTitle}
        />
      }
    >
      {(close) => <TaskDetail {...props} title={title} formId={formId} onClose={close} />}
    </Modal>
  );
}
