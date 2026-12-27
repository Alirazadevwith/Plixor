import { useQueryClient } from "@tanstack/react-query";
import DocumentUpload from "./DocumentUpload";

const GRADEABLE = ["ok", "low_quality"];

const AnswerAttachment = ({ submissionId, questionId, disabled = false, onAttachmentChange }) => {
  const queryClient = useQueryClient();
  const endpoint = `/submissions/${submissionId}/answers/${questionId}/attachment`;

  return (
    <DocumentUpload
      endpoint={endpoint}
      disabled={disabled}
      hint="PDF, Word (DOCX), PowerPoint (PPTX), notebook, text or source code, up to 10 MB. Optional — you can also just type above."
      onResult={(data) => {
        onAttachmentChange?.(GRADEABLE.includes(data.extraction_status));
        queryClient.invalidateQueries({ queryKey: ["exam-questions"] });
      }}
      onRemoved={() => onAttachmentChange?.(false)}
    />
  );
};

export default AnswerAttachment;
