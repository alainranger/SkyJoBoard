<script lang="ts">
  let {
    message,
    tone = "error",
  }: {
    message: string;
    tone?: "error" | "success";
  } = $props();
</script>

<p
  class={[
    "rounded-lg border p-3 text-sm",
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-green-200 bg-green-50 text-green-800",
  ]}
  role={tone === "error" ? "alert" : "status"}
>
  {message}
</p>
