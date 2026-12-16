<script lang="ts">
	import { Input } from '$lib/components/ui/input';
	import {
		hasMoneyFormula,
		moneyExpressionChars,
		parseMoneyExpression
	} from '$lib/client/money-expression';
	let {
		value = $bindable(),
		unit,
		invalid = false,
		placeholder = '0',
		label,
		hideSuffix = false
	}: {
		value: number | undefined | null;
		unit: number;
		invalid?: boolean;
		placeholder?: string;
		label: string;
		hideSuffix?: boolean;
	} = $props();
	let inputText = $state('');
	let blurredInvalid = $state(false);
	const parsed = $derived(parseMoneyExpression(inputText));
	const isFormula = $derived(hasMoneyFormula(inputText));
	const unitLabel = $derived(unit === 1000 ? 'nghìn đồng' : 'đồng');
	const suffixText = $derived(
		isFormula && parsed !== null && parsed >= 0 ? `= ${parsed} ${unitLabel}` : unitLabel
	);
	$effect(() => {
		if ((value ?? null) !== parseMoneyExpression(inputText)) {
			inputText = value == null ? '' : String(Math.max(0, value));
			blurredInvalid = false;
		}
	});
	function updateAmount(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const next = input.value;
		if (!moneyExpressionChars.test(next)) {
			input.value = inputText;
			return;
		}
		inputText = next;
		blurredInvalid = false;
		value = parseMoneyExpression(next);
	}
	function resolveFormula() {
		if (parsed === null) {
			blurredInvalid = inputText.trim() !== '';
			return;
		}
		blurredInvalid = false;
		if (isFormula && parsed >= 0) inputText = String(parsed);
	}
	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') resolveFormula();
	}
	function preventInvalidInput(event: InputEvent) {
		if (event.data && !moneyExpressionChars.test(event.data)) event.preventDefault();
	}
	function validatePaste(event: ClipboardEvent) {
		if (!moneyExpressionChars.test(event.clipboardData?.getData('text') ?? '')) event.preventDefault();
	}
</script>

<div class="money-input">
	<Input
		type="text"
		inputmode="text"
		autocomplete="off"
		aria-label={label}
		aria-invalid={invalid || blurredInvalid}
		{placeholder}
		value={inputText}
		oninput={updateAmount}
		onblur={resolveFormula}
		onkeydown={handleKeydown}
		onbeforeinput={preventInvalidInput}
		onpaste={validatePaste}
	/>
	{#if !hideSuffix}<span class="money-suffix" aria-hidden="true"
			><span class="money-mirror">{inputText || placeholder}</span><span>{' ' + suffixText}</span></span
		>{/if}
</div>
