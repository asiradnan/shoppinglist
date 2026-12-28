let shoppingList = []
let deletedCount = 0
let currentCategory = "All"
let isFetching = true
let animatedItemId = null
let isDragging = false
let pendingRender = false
const deletingIds = new Set()
const updatingIds = new Set()
const API_URL = "https://shoppinglistbackend.asiradnan.com/api"

const itemAddForm = document.getElementById("itemAddForm")
const shoppingListDisplay = document.getElementById("shoppingList")
const checkedListDisplay = document.getElementById("checkedList")
const fetching = document.getElementById("fetching")
const shoppingListHeading = document.getElementById("shoppingListHeading")
const checkedListDetails = document.getElementById("checkedListDetails")

itemAddForm.addEventListener("submit", (event) => {
	event.preventDefault()
	addItemToList()
})


function removeLoadingScreen() {
	document.getElementById("loadingDiv").style.display = "none"
	document.querySelector("main").style.display = "flex"
}

async function fetchUserAndShoppingList() {
	if (localStorage.getItem("user") == null) {
		await fetchUser()
	}
	removeLoadingScreen()
	await fetchShoppingList();
}

async function fetchShoppingList() {
	await setFamily()
	const selectedFamilyId = JSON.parse(localStorage.getItem("family"))?.id
	if (!selectedFamilyId) {
		fetching.classList.add("noSpinner")
		fetching.textContent = "Join a family or create one"
		return
	}
	isFetching = true
	const response = await fetch('https://shoppinglistbackend.asiradnan.com/api/items/', {
		credentials: 'include'
	});
	if (response.status == 401 || response.status == 403) window.location.href = `https://accounts.asiradnan.com/login?next=${encodeURIComponent(window.location.href)}`
	const data = await response.json();
	console.log(data);
	shoppingList = data.filter((item) => item.family == selectedFamilyId);
	console.log(shoppingList)
	displayList()
}


async function addItemToList() {
	const itemInput = document.querySelector("#itemName")
	const name = itemInput.value.trim()
	if (name === "") return;
	const selectedFamilyId = JSON.parse(localStorage.getItem("family"))?.id
	if (!selectedFamilyId) {
		await showAlertDialog({
			title: "No Family Selected",
			message: "Please create or select a family first.",
			variant: "error"
		})
		return
	}

	const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`
	const tempItem = {
		id: tempId,
		name,
		family: selectedFamilyId,
		completed: false,
		cost: 0,
		_pending: true
	}

	itemInput.value = ""
	itemInput.focus()
	shoppingList.push(tempItem)
	animatedItemId = tempId
	displayList()

	try {
		const response = await fetch(`${API_URL}/items/`, {
			method: "POST",
			headers: {
				'Content-Type': 'application/json',
				'X-CSRFToken': getCookie()
			},
			body: JSON.stringify({ name, family: selectedFamilyId }),
			credentials: "include"
		})
		if (!response.ok) throw new Error("Failed to add item")

		const data = await response.json()
		const pendingIdx = shoppingList.findIndex((item) => item.id === tempId)
		if (pendingIdx !== -1) {
			shoppingList[pendingIdx] = data
		} else {
			shoppingList.push(data)
		}
		displayList()
	} catch (err) {
		const pendingIdx = shoppingList.findIndex((item) => item.id === tempId)
		if (pendingIdx !== -1) {
			shoppingList.splice(pendingIdx, 1)
			displayList()
		}
		await showAlertDialog({
			title: "Couldn't Add Item",
			message: `Failed to add "${name}". Please try again.`,
			variant: "error"
		})
	}
}

async function updateItem(itemToBeUpdated) {
	const response = await fetch(`${API_URL}/items/${itemToBeUpdated.id}/`, {
		method: "PUT",
		headers: {
			'Content-Type': 'application/json',
			'X-CSRFToken': getCookie()
		},
		credentials: "include",
		body: JSON.stringify(itemToBeUpdated),
	})
	const data = await response.json();
	console.log(data)
	return data
}

async function deleteItem(id, button) {
	const item = shoppingList.find((entry) => entry.id === id)
	if (!item || deletingIds.has(id) || updatingIds.has(id)) return
	deletingIds.add(id)
	if (button) {
		button.disabled = true
		button.textContent = ""
		button.classList.add("deleting")
		const siblingAction = button.previousElementSibling
		if (siblingAction && siblingAction.tagName === "BUTTON") siblingAction.disabled = true
	}
	try {
		const response = await fetch(`${API_URL}/items/${id}/`, {
			method: "DELETE",
			headers: {
				'Content-Type': 'application/json',
				'X-CSRFToken': getCookie()
			},
			credentials: "include"
		})
		if (!response.ok) throw new Error("Failed to delete item")
		const li = document.querySelector(`li[data-item-id="${CSS.escape(String(id))}"]`)
		if (li) {
			li.classList.add("item-deleting")
			await new Promise((resolve) => setTimeout(resolve, 260))
		}
		deletingIds.delete(id)
		const currentIdx = shoppingList.findIndex((entry) => entry.id === id)
		if (currentIdx !== -1) shoppingList.splice(currentIdx, 1)
		displayList()
	} catch (err) {
		deletingIds.delete(id)
		displayList()
	}
}

function displayList() {
	if (isDragging) {
		pendingRender = true
		return
	}
	const selectedFamily = JSON.parse(localStorage.getItem("family"))
	const selectedFamilyId = selectedFamily.id
	document.getElementById("headerWithFamilyName").textContent = `${selectedFamily.name} Family Shopping List`
	fetching.style.display = "none"
	checkedListDisplay.replaceChildren()
	shoppingList.filter((item) => item.family == selectedFamilyId)
	if (shoppingList.length === 0) {
		shoppingListDisplay.replaceChildren()
		checkedListDisplay.replaceChildren()
		document.getElementById("hr").classList.add("vanish")
		checkedListDetails.classList.add("vanish")
		shoppingListHeading.classList.add("vanish")
		const emptyDiv = document.createElement("div")
		emptyDiv.classList.add("emptyState")
		emptyDiv.innerHTML = `
			<div class="emptyStateIcon">🧺</div>
			<h4>Your list is empty</h4>
			<p>Add an item above or <a href="family.html">switch family</a>.</p>
		`
		shoppingListDisplay.appendChild(emptyDiv)
		return
	}
	let checkedList = []
	let uncheckedList = []
	let checkedIdices = []
	let uncheckedIdices = []
	shoppingList.forEach((item, idx) => {
		if (item.completed) {
			checkedList.push(item)
			checkedIdices.push(idx)
		}
		else {
			uncheckedList.push(item)
			uncheckedIdices.push(idx)
		}
	})
	displayUncheckedList(uncheckedList, uncheckedIdices)
	document.getElementById("stillToGet").textContent = uncheckedList.length
	document.getElementById("doneCount").textContent = checkedList.length
	if (checkedList.length) {
		let totalCost = 0
		checkedList.forEach((item, idx) => {
			totalCost += item.cost
			const li = document.createElement("li")
			li.dataset.itemId = item.id
			const isDeleting = deletingIds.has(item.id)
			const isUpdating = updatingIds.has(item.id)
			const div = document.createElement("div")
			div.id = "checkedListDiv"
			const img = document.createElement('img');
			img.src = './assets/check.svg';
			img.alt = 'Checkmark';

			const itemName = document.createElement("span")
			itemName.textContent = `${item.name}`
			itemName.classList.add("completed")

			const cost = document.createElement("span")
			cost.id = "cost"
			cost.innerText = item.cost + " Taka"
			cost.classList.add("cost")

			const clearButton = document.createElement("button")
			clearButton.id = "clearButton"
			clearButton.textContent = isUpdating ? "" : "Clear"
			if (isUpdating) {
				clearButton.disabled = true
				clearButton.classList.add("clearing")
			} else if (isDeleting) {
				clearButton.disabled = true
			} else {
				clearButton.addEventListener("click", () => toggleCompletedStatus(item.id, clearButton))
			}

			const deleteButton = document.createElement("button")
			deleteButton.textContent = isDeleting ? "" : "\u2715"
			if (isDeleting) {
				deleteButton.disabled = true
				deleteButton.classList.add("deleting")
			} else if (isUpdating) {
				deleteButton.disabled = true
			} else {
				deleteButton.addEventListener("click", () => deleteItem(item.id, deleteButton))
			}
			div.appendChild(img)
			div.appendChild(itemName)

			div.appendChild(cost)
			div.appendChild(clearButton)
			div.appendChild(deleteButton)
			li.appendChild(div)
			if (item.id === animatedItemId) {
				li.classList.add("item-entering")
			}
			checkedListDisplay.appendChild(li)
		})
		document.getElementById("totalAmount").textContent = `${totalCost} Taka`
		document.getElementById("hr").classList.remove("vanish")
		checkedListDetails.classList.remove("vanish")
	}
	else {
		document.getElementById("hr").classList.add("vanish")
		checkedListDetails.classList.add("vanish")
	}
	animatedItemId = null
}

function displayUncheckedList(uncheckedList, uncheckedIdices) {
	shoppingListHeading.classList.remove("vanish")
	shoppingListDisplay.replaceChildren()
	uncheckedList.forEach((item, idx) => {
		const li = document.createElement("li")
		li.dataset.itemId = item.id
		const isDeleting = deletingIds.has(item.id)
		const isUpdating = updatingIds.has(item.id)
		const div = document.createElement("div")
		const itemName = document.createElement("span")
		itemName.textContent = `${item.name}`


		const dragHandle = document.createElement("button")
		dragHandle.type = "button"
		dragHandle.classList.add("dragHandle")
		dragHandle.setAttribute("aria-label", `Drag to reorder ${item.name}`)
		dragHandle.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>`
		if (item._pending || isDeleting || isUpdating) {
			dragHandle.disabled = true
		} else {
			dragHandle.addEventListener("pointerdown", (event) => startItemDrag(event, li, dragHandle))
		}

		const doneButton = document.createElement("button")
		doneButton.textContent = (item._pending || isUpdating) ? "" : "\u2713 Done"
		doneButton.classList.add("doneButton")
		if (item._pending || isUpdating) {
			doneButton.disabled = true
			doneButton.classList.add("clearing")
		} else if (isDeleting) {
			doneButton.disabled = true
		} else {
			doneButton.addEventListener("click", () => toggleCompletedStatus(item.id, doneButton))
		}

		const deleteButton = document.createElement("button")
		deleteButton.textContent = isDeleting ? "" : "\u2715"
		if (isDeleting) {
			deleteButton.disabled = true
			deleteButton.classList.add("deleting")
		} else if (item._pending || isUpdating) {
			deleteButton.disabled = true
		} else {
			deleteButton.addEventListener("click", () => deleteItem(item.id, deleteButton))
		}

		div.appendChild(dragHandle)
		div.appendChild(itemName)
		div.appendChild(doneButton)
		div.appendChild(deleteButton)
		li.appendChild(div)
		if (item._pending) {
			li.classList.add("item-pending")
		}
		if (item.id === animatedItemId) {
			li.classList.add("item-entering")
		}
		shoppingListDisplay.appendChild(li)
	})
}


async function toggleCompletedStatus(id, button) {
	let itemToBeUpdated = shoppingList.find((entry) => entry.id === id)
	if (!itemToBeUpdated || updatingIds.has(id) || deletingIds.has(id)) return
	const wasCompleted = itemToBeUpdated.completed
	if (wasCompleted) {
		itemToBeUpdated.cost = 0;
	}
	else {
		const cost = await showCostDialog(itemToBeUpdated.name)
		if (cost == null) return
		itemToBeUpdated.cost = cost
	}
	itemToBeUpdated.completed = !wasCompleted
	updatingIds.add(id)
	if (button) {
		button.disabled = true
		button.textContent = ""
		button.classList.add("clearing")
		const siblingDelete = button.nextElementSibling
		if (siblingDelete && siblingDelete.tagName === "BUTTON") siblingDelete.disabled = true
	}
	try {
		const updatedItem = await updateItem(itemToBeUpdated)
		const li = document.querySelector(`li[data-item-id="${CSS.escape(String(id))}"]`)
		if (li) {
			li.classList.add(wasCompleted ? "item-unchecking" : "item-completing")
			await new Promise((resolve) => setTimeout(resolve, 260))
		}
		updatingIds.delete(id)
		const currentIdx = shoppingList.findIndex((item) => item.id === updatedItem.id)
		if (currentIdx !== -1) shoppingList[currentIdx] = updatedItem
		animatedItemId = updatedItem.id
		displayList()
	} catch (err) {
		itemToBeUpdated.completed = wasCompleted
		updatingIds.delete(id)
		displayList()
	}
}


async function persistItemOrder(familyId, orderedIds, previousList) {
	try {
		const response = await fetch(`${API_URL}/items/reorder/`, {
			method: "PATCH",
			headers: {
				'Content-Type': 'application/json',
				'X-CSRFToken': getCookie()
			},
			credentials: "include",
			body: JSON.stringify({ family: familyId, ordered_ids: orderedIds })
		})
		if (!response.ok) throw new Error("Failed to save item order")
	} catch (err) {
		shoppingList = previousList
		displayList()
		await showAlertDialog({
			title: "Couldn't Save Order",
			message: "Failed to save the new item order. Please try again.",
			variant: "error"
		})
	}
}

function animateSiblingSwap(el, topBefore) {
	const topAfter = el.getBoundingClientRect().top
	const delta = topBefore - topAfter
	if (!delta) return
	el.style.transition = "none"
	el.style.transform = `translateY(${delta}px)`
	requestAnimationFrame(() => {
		el.style.transition = "transform 180ms cubic-bezier(0.2, 0, 0, 1)"
		el.style.transform = ""
		el.addEventListener("transitionend", () => {
			el.style.transition = ""
		}, { once: true })
	})
}

function startItemDrag(event, li, handle) {
	if (event.pointerType === "mouse" && event.button !== 0) return
	if (shoppingListDisplay.children.length < 2) return

	event.preventDefault()
	isDragging = true
	handle.setPointerCapture(event.pointerId)

	const initialOrder = Array.from(shoppingListDisplay.children).map((el) => el.dataset.itemId)
	let anchorY = event.clientY
	let currentClientY = event.clientY
	let autoScrollRaf = null

	li.classList.add("item-dragging")
	document.body.classList.add("is-dragging")

	function updatePosition() {
		li.style.transform = `translateY(${currentClientY - anchorY}px)`

		const dragRect = li.getBoundingClientRect()
		const dragCenterY = dragRect.top + dragRect.height / 2

		const prev = li.previousElementSibling
		if (prev) {
			const prevRect = prev.getBoundingClientRect()
			if (dragCenterY < prevRect.top + prevRect.height / 2) {
				const liTopBefore = dragRect.top
				const prevTopBefore = prevRect.top
				shoppingListDisplay.insertBefore(li, prev)
				const liTopAfter = li.getBoundingClientRect().top
				anchorY += liTopAfter - liTopBefore
				li.style.transform = `translateY(${currentClientY - anchorY}px)`
				animateSiblingSwap(prev, prevTopBefore)
				return
			}
		}

		const next = li.nextElementSibling
		if (next) {
			const nextRect = next.getBoundingClientRect()
			if (dragCenterY > nextRect.top + nextRect.height / 2) {
				const liTopBefore = dragRect.top
				const nextTopBefore = nextRect.top
				shoppingListDisplay.insertBefore(next, li)
				const liTopAfter = li.getBoundingClientRect().top
				anchorY += liTopAfter - liTopBefore
				li.style.transform = `translateY(${currentClientY - anchorY}px)`
				animateSiblingSwap(next, nextTopBefore)
			}
		}
	}

	function runAutoScroll() {
		if (!isDragging) return
		const edgeThreshold = 72
		const maxStep = 10
		let scrollByY = 0
		if (currentClientY < edgeThreshold) {
			scrollByY = -Math.ceil(((edgeThreshold - currentClientY) / edgeThreshold) * maxStep)
		} else if (currentClientY > window.innerHeight - edgeThreshold) {
			scrollByY = Math.ceil(((currentClientY - (window.innerHeight - edgeThreshold)) / edgeThreshold) * maxStep)
		}
		if (scrollByY !== 0) {
			const prevScrollY = window.scrollY
			window.scrollBy(0, scrollByY)
			const actualScroll = window.scrollY - prevScrollY
			if (actualScroll !== 0) {
				anchorY -= actualScroll
				updatePosition()
			}
		}
		autoScrollRaf = requestAnimationFrame(runAutoScroll)
	}
	autoScrollRaf = requestAnimationFrame(runAutoScroll)

	function onPointerMove(moveEvent) {
		if (moveEvent.pointerId !== event.pointerId) return
		currentClientY = moveEvent.clientY
		updatePosition()
	}

	function finishDrag(endEvent) {
		if (endEvent.pointerId !== event.pointerId) return
		handle.removeEventListener("pointermove", onPointerMove)
		handle.removeEventListener("pointerup", finishDrag)
		handle.removeEventListener("pointercancel", finishDrag)
		if (autoScrollRaf) cancelAnimationFrame(autoScrollRaf)

		isDragging = false
		li.classList.remove("item-dragging")
		document.body.classList.remove("is-dragging")
		li.style.transform = ""

		const finalDomIds = Array.from(shoppingListDisplay.children).map((el) => el.dataset.itemId)
		const orderChanged = finalDomIds.some((id, idx) => id !== initialOrder[idx])

		if (orderChanged) {
			const previousList = [...shoppingList]
			const itemById = new Map(shoppingList.map((item) => [String(item.id), item]))
			const reorderedUnchecked = finalDomIds
				.map((id) => itemById.get(id))
				.filter(Boolean)
			reorderedUnchecked.forEach((item, index) => {
				item.position = index
			})
			const completedItems = shoppingList.filter((item) => item.completed)
			shoppingList = [...reorderedUnchecked, ...completedItems]

			const selectedFamilyId = JSON.parse(localStorage.getItem("family"))?.id
			const persistedIds = reorderedUnchecked
				.filter((item) => !item._pending)
				.map((item) => item.id)

			if (selectedFamilyId && persistedIds.length > 0) {
				persistItemOrder(selectedFamilyId, persistedIds, previousList)
			}
		}

		if (pendingRender) {
			pendingRender = false
			displayList()
		}
	}

	handle.addEventListener("pointermove", onPointerMove)
	handle.addEventListener("pointerup", finishDrag)
	handle.addEventListener("pointercancel", finishDrag)
}

fetchUserAndShoppingList()


