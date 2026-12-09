from app.core.database import SessionLocal
from app.models import LLMRequest, Evaluation


db = SessionLocal()

try:
    # Find the existing LLM request
    request = db.query(LLMRequest).filter(
        LLMRequest.model_name == "GPT-4.1"
    ).first()

    if not request:
        raise Exception("LLM request not found.")

    # Check whether evaluations already exist
    existing = db.query(Evaluation).filter(
        Evaluation.llm_request_id == request.id
    ).first()

    if existing:
        print("Evaluations already exist for this request.")
    else:
        # Evaluation 1: LLM-as-a-Judge
        judge_evaluation = Evaluation(
            llm_request_id=request.id,
            evaluation_method="llm_judge",
            metric_name="relevance",
            score=0.95,
            verdict="pass",
            reason="The response directly addresses the user's question.",
            evaluator_model="GPT-4.1",
        )

        # Evaluation 2: Rule-based
        rule_evaluation = Evaluation(
            llm_request_id=request.id,
            evaluation_method="rule_based",
            metric_name="response_not_empty",
            score=1.0,
            verdict="pass",
            reason="The generated response is not empty.",
            evaluator_model=None,
        )

        db.add_all([
            judge_evaluation,
            rule_evaluation,
        ])

        db.commit()

        print("Evaluations created successfully!")

        print("\nLLM-as-a-Judge:")
        print(f"Metric: {judge_evaluation.metric_name}")
        print(f"Score: {judge_evaluation.score}")
        print(f"Verdict: {judge_evaluation.verdict}")

        print("\nRule-based:")
        print(f"Metric: {rule_evaluation.metric_name}")
        print(f"Score: {rule_evaluation.score}")
        print(f"Verdict: {rule_evaluation.verdict}")

except Exception as error:
    db.rollback()
    print("Error:", error)

finally:
    db.close()
